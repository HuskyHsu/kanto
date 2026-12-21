// WebUSB-backed SerialPort adapter for environments where Web Serial is unavailable or
// cannot see USB-UART bridges (e.g. Android Chrome with CH340/CP210x/FTDI).
// Implements the subset of the Web Serial SerialPort interface used by EspDevice and
// esptool-js Transport: getInfo(), open(), close(), setSignals(), readable, writable.

const VENDOR_CH340 = 0x1a86;
const VENDOR_CP210X = 0x10c4;
const VENDOR_FTDI = 0x0403;

const USB_CLASS_CDC_COMM = 0x02;
const USB_CLASS_CDC_DATA = 0x0a;
const USB_CLASS_VENDOR = 0xff;

export function isAndroidUserAgent() {
    return typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
}

export function hasWebSerial() {
    return typeof navigator !== 'undefined' && Boolean(navigator.serial);
}

export function hasWebUsb() {
    return typeof navigator !== 'undefined' && Boolean(navigator.usb);
}

// On Android, Chrome either lacks navigator.serial or only exposes Bluetooth RFCOMM
// through it, so USB-UART bridges like CH340 require WebUSB.
export function shouldUseWebUsb() {
    if (!hasWebUsb()) return false;
    return !hasWebSerial() || isAndroidUserAgent();
}

export function isWebUsbSerialAvailable() {
    return hasWebSerial() || hasWebUsb();
}

export async function requestWebUsbPort(filters) {
    const usbFilters = (filters ?? []).map((f) => ({ vendorId: f.usbVendorId }));
    const device = await navigator.usb.requestDevice({ filters: usbFilters });
    return new WebUsbSerialPort(device);
}

export async function getWebUsbPorts(filters) {
    if (!hasWebUsb()) return [];
    const allowed = new Set((filters ?? []).map((f) => f.usbVendorId));
    const devices = await navigator.usb.getDevices();
    return devices
        .filter((d) => allowed.size === 0 || allowed.has(d.vendorId))
        .map((d) => new WebUsbSerialPort(d));
}

function findEndpoints(device) {
    const config = device.configuration ?? device.configurations?.[0];
    if (!config) throw new Error('USB device has no configuration.');

    let cdcCommIface = null;
    let dataIface = null;
    let inEp = null;
    let outEp = null;

    for (const iface of config.interfaces) {
        const alt = iface.alternate;
        if (alt.interfaceClass === USB_CLASS_CDC_COMM && cdcCommIface === null) {
            cdcCommIface = iface.interfaceNumber;
        }
        const bulkIn = alt.endpoints.find((ep) => ep.direction === 'in' && ep.type === 'bulk');
        const bulkOut = alt.endpoints.find((ep) => ep.direction === 'out' && ep.type === 'bulk');
        if (bulkIn && bulkOut) {
            // Prefer CDC Data or Vendor-specific interfaces over unrelated ones
            if (
                dataIface === null ||
                alt.interfaceClass === USB_CLASS_CDC_DATA ||
                alt.interfaceClass === USB_CLASS_VENDOR
            ) {
                dataIface = iface.interfaceNumber;
                inEp = bulkIn;
                outEp = bulkOut;
            }
        }
    }

    if (dataIface === null || !inEp || !outEp) {
        throw new Error('Could not find bulk IN/OUT endpoints on USB device.');
    }

    const driver = detectDriver(device, config, dataIface, cdcCommIface);
    return { driver, cdcCommIface, dataIface, inEp, outEp };
}

function detectDriver(device, config, dataIface, cdcCommIface) {
    const ifaceObj = config.interfaces.find((i) => i.interfaceNumber === dataIface);
    const ifaceClass = ifaceObj?.alternate?.interfaceClass;
    if (cdcCommIface !== null || ifaceClass === USB_CLASS_CDC_DATA) {
        return 'cdc';
    }
    if (device.vendorId === VENDOR_CH340) return 'ch340';
    if (device.vendorId === VENDOR_CP210X) return 'cp210x';
    if (device.vendorId === VENDOR_FTDI) return 'ftdi';
    return 'cdc';
}

function ch340BaudParams(baudRate) {
    if (baudRate <= 0) throw new Error(`Invalid baud rate: ${baudRate}`);
    let factor = Math.round(1532620800 / baudRate);
    let divisor = 3;
    while (factor > 0xfff0 && divisor > 0) {
        factor >>= 3;
        divisor -= 1;
    }
    if (factor > 0xfff0) {
        throw new Error(`Unsupported CH340 baud rate: ${baudRate}`);
    }
    factor = 0x10000 - factor;
    const val1 = (factor & 0xff00) | divisor | 0x80;
    const val2 = factor & 0xff;
    return { val1, val2 };
}

function ftdiBaudParams(baudRate) {
    const baseClock = 48000000;
    const divisor = Math.round(baseClock / (baudRate * 2));
    const subDiv = divisor & 0x07;
    const intDiv = divisor >> 3;
    const fracBits = [0, 3, 2, 4, 1, 5, 6, 7][subDiv];
    const value = (intDiv & 0x3fff) | ((fracBits & 0x03) << 14);
    const index = (fracBits >> 2) & 0x01;
    return { value, index };
}

export class WebUsbSerialPort {
    constructor(usbDevice) {
        this.usbDevice = usbDevice;
        this.readable = null;
        this.writable = null;
        this._open = false;
        this._driver = null;
        this._cdcCommIface = null;
        this._dataIface = null;
        this._inEp = null;
        this._outEp = null;
        this._dtr = false;
        this._rts = false;
        this._readAborted = false;
        this._readController = null;
        this._onUsbDisconnect = null;
        this._rxBytes = 0;
        this._txBytes = 0;
    }

    getDebugInfo() {
        return {
            vid: `0x${this.usbDevice.vendorId.toString(16).padStart(4, '0')}`,
            pid: `0x${this.usbDevice.productId.toString(16).padStart(4, '0')}`,
            driver: this._driver,
            inEp: this._inEp?.endpointNumber ?? null,
            outEp: this._outEp?.endpointNumber ?? null,
            rxBytes: this._rxBytes,
            txBytes: this._txBytes,
        };
    }

    getInfo() {
        return {
            usbVendorId: this.usbDevice.vendorId,
            usbProductId: this.usbDevice.productId,
        };
    }

    async open({ baudRate = 115200 } = {}) {
        if (this._open) {
            await this.close();
        }
        await this.usbDevice.open();
        if (this.usbDevice.configuration === null) {
            await this.usbDevice.selectConfiguration(1);
        }

        const { driver, cdcCommIface, dataIface, inEp, outEp } = findEndpoints(this.usbDevice);
        this._driver = driver;
        this._cdcCommIface = cdcCommIface;
        this._dataIface = dataIface;
        this._inEp = inEp;
        this._outEp = outEp;

        if (cdcCommIface !== null && cdcCommIface !== dataIface) {
            await this.usbDevice.claimInterface(cdcCommIface);
        }
        await this.usbDevice.claimInterface(dataIface);

        await this._initDriver(baudRate);

        this._open = true;
        this._readAborted = false;
        this._attachDisconnectListener();
        this._createStreams();
    }

    _attachDisconnectListener() {
        this._detachDisconnectListener();
        if (typeof navigator === 'undefined' || !navigator.usb) return;
        this._onUsbDisconnect = (event) => {
            if (event.device !== this.usbDevice) return;
            this._open = false;
            this._readAborted = true;
            if (this._readController) {
                try { this._readController.close(); } catch {}
                this._readController = null;
            }
        };
        navigator.usb.addEventListener('disconnect', this._onUsbDisconnect);
    }

    _detachDisconnectListener() {
        if (this._onUsbDisconnect && typeof navigator !== 'undefined' && navigator.usb) {
            navigator.usb.removeEventListener('disconnect', this._onUsbDisconnect);
        }
        this._onUsbDisconnect = null;
    }

    async _initDriver(baudRate) {
        const dev = this.usbDevice;
        if (this._driver === 'ch340') {
            try {
                await dev.controlTransferIn({
                    requestType: 'vendor',
                    recipient: 'device',
                    request: 0x5f,
                    value: 0,
                    index: 0,
                }, 2);
            } catch {
                // Some CH340 clones do not implement version query (0x5f)
            }
            await this._controlOut({
                requestType: 'vendor',
                recipient: 'device',
                request: 0xa1,
                value: 0,
                index: 0,
            });
            await this._setBaudRate(baudRate);
            // Enable RX/TX with 8N1 framing
            await this._controlOut({
                requestType: 'vendor',
                recipient: 'device',
                request: 0x9a,
                value: 0x2518,
                index: 0x00c3,
            });
            // Disable hardware flow control (RTS/CTS)
            await this._controlOut({
                requestType: 'vendor',
                recipient: 'device',
                request: 0x9a,
                value: 0x2727,
                index: 0x0000,
            });
            await this.setSignals({ dataTerminalReady: false, requestToSend: false });
        } else if (this._driver === 'cp210x') {
            await dev.controlTransferOut({
                requestType: 'vendor',
                recipient: 'interface',
                request: 0x00,
                value: 0x0001,
                index: this._dataIface,
            });
            await this._setBaudRate(baudRate);
            await this.setSignals({ dataTerminalReady: false, requestToSend: false });
        } else if (this._driver === 'ftdi') {
            await dev.controlTransferOut({
                requestType: 'vendor',
                recipient: 'device',
                request: 0x00,
                value: 0x0000,
                index: this._dataIface + 1,
            });
            await this._setBaudRate(baudRate);
            await this.setSignals({ dataTerminalReady: false, requestToSend: false });
        } else {
            await this._setBaudRate(baudRate);
            await this.setSignals({ dataTerminalReady: true, requestToSend: false });
        }
    }

    async _controlOut(setup, data) {
        const res = await this.usbDevice.controlTransferOut(setup, data);
        if (res.status !== 'ok') {
            throw new Error(`USB controlTransferOut failed (${res.status}) req=0x${setup.request.toString(16)}`);
        }
        return res;
    }

    async _setBaudRate(baudRate) {
        const dev = this.usbDevice;
        if (this._driver === 'ch340') {
            const { val1, val2 } = ch340BaudParams(baudRate);
            await this._controlOut({
                requestType: 'vendor',
                recipient: 'device',
                request: 0x9a,
                value: 0x1312,
                index: val1,
            });
            await this._controlOut({
                requestType: 'vendor',
                recipient: 'device',
                request: 0x9a,
                value: 0x0f2c,
                index: val2,
            });
        } else if (this._driver === 'cp210x') {
            const data = new DataView(new ArrayBuffer(4));
            data.setUint32(0, baudRate, true);
            await dev.controlTransferOut({
                requestType: 'vendor',
                recipient: 'interface',
                request: 0x1e,
                value: 0,
                index: this._dataIface,
            }, data);
        } else if (this._driver === 'ftdi') {
            const { value, index } = ftdiBaudParams(baudRate);
            await dev.controlTransferOut({
                requestType: 'vendor',
                recipient: 'device',
                request: 0x03,
                value,
                index: (index << 8) | (this._dataIface + 1),
            });
        } else {
            const iface = this._cdcCommIface ?? this._dataIface;
            const lineCoding = new ArrayBuffer(7);
            const view = new DataView(lineCoding);
            view.setUint32(0, baudRate, true);
            view.setUint8(4, 0); // 1 stop bit
            view.setUint8(5, 0); // no parity
            view.setUint8(6, 8); // 8 data bits
            await dev.controlTransferOut({
                requestType: 'class',
                recipient: 'interface',
                request: 0x20,
                value: 0,
                index: iface,
            }, lineCoding);
        }
    }

    async setSignals({ dataTerminalReady, requestToSend } = {}) {
        if (typeof dataTerminalReady === 'boolean') this._dtr = dataTerminalReady;
        if (typeof requestToSend === 'boolean') this._rts = requestToSend;

        const dev = this.usbDevice;
        if (this._driver === 'ch340') {
            // CH340 modem control bits are active-low: bit 5 = DTR, bit 6 = RTS
            let control = 0;
            if (this._dtr) control |= 0x20;
            if (this._rts) control |= 0x40;
            await dev.controlTransferOut({
                requestType: 'vendor',
                recipient: 'device',
                request: 0xa4,
                value: (~control) & 0xff,
                index: 0,
            });
        } else if (this._driver === 'cp210x') {
            const val = (this._dtr ? 0x0101 : 0x0100) | (this._rts ? 0x0202 : 0x0200);
            await dev.controlTransferOut({
                requestType: 'vendor',
                recipient: 'interface',
                request: 0x07,
                value: val,
                index: this._dataIface,
            });
        } else if (this._driver === 'ftdi') {
            const val = (this._dtr ? 0x0101 : 0x0100) | (this._rts ? 0x0202 : 0x0200);
            await dev.controlTransferOut({
                requestType: 'vendor',
                recipient: 'device',
                request: 0x01,
                value: val,
                index: this._dataIface + 1,
            });
        } else {
            const iface = this._cdcCommIface ?? this._dataIface;
            const val = (this._dtr ? 0x01 : 0) | (this._rts ? 0x02 : 0);
            await dev.controlTransferOut({
                requestType: 'class',
                recipient: 'interface',
                request: 0x22,
                value: val,
                index: iface,
            });
        }
    }

    _createStreams() {
        const transferSize = Math.max((this._inEp.packetSize || 64) * 8, 512);
        const inEndpoint = this._inEp.endpointNumber;
        const outEndpoint = this._outEp.endpointNumber;

        this.readable = new ReadableStream({
            start: (controller) => {
                this._readController = controller;
                const pump = async () => {
                    while (this._open && !this._readAborted) {
                        try {
                            const result = await this.usbDevice.transferIn(inEndpoint, transferSize);
                            if (result.status !== 'ok') {
                                if (result.status === 'stall') {
                                    await this.usbDevice.clearHalt('in', inEndpoint);
                                    continue;
                                }
                                controller.close();
                                return;
                            }
                            if (!result.data || result.data.byteLength === 0) continue;

                            let bytes = new Uint8Array(
                                result.data.buffer,
                                result.data.byteOffset,
                                result.data.byteLength,
                            );
                            // FTDI prepends a 2-byte modem/line status header to every IN packet
                            if (this._driver === 'ftdi') {
                                if (bytes.length <= 2) continue;
                                bytes = bytes.subarray(2);
                            }
                            this._rxBytes += bytes.byteLength;
                            controller.enqueue(new Uint8Array(bytes));
                        } catch (err) {
                            if (!this._readAborted && this._open) {
                                controller.error(err);
                            } else {
                                try { controller.close(); } catch {}
                            }
                            return;
                        }
                    }
                    try { controller.close(); } catch {}
                };
                pump();
            },
            cancel: () => {
                this._readAborted = true;
                this._readController = null;
            },
        });

        this.writable = new WritableStream({
            write: async (chunk) => {
                if (!this._open) throw new Error('Port is closed');
                const data = chunk instanceof Uint8Array ? chunk : new Uint8Array(chunk);
                if (data.byteLength === 0) return;
                this._txBytes += data.byteLength;
                let result = await this.usbDevice.transferOut(outEndpoint, data);
                if (result.status === 'stall') {
                    await this.usbDevice.clearHalt('out', outEndpoint);
                    result = await this.usbDevice.transferOut(outEndpoint, data);
                }
                if (result.status !== 'ok') {
                    throw new Error(`USB transferOut failed: ${result.status}`);
                }
            },
        });
    }

    async close() {
        this._open = false;
        this._readAborted = true;
        this._detachDisconnectListener();
        if (this._readController) {
            try { this._readController.close(); } catch {}
            this._readController = null;
        }
        this.readable = null;
        this.writable = null;
        try { await this.usbDevice.close(); } catch {}
        this._dataIface = null;
        this._cdcCommIface = null;
    }
}
