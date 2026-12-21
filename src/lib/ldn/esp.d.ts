export interface EspDeviceInfo {
  chip: string;
  version: string;
  build?: string;
}

export interface KeyStatusFlags {
  kek?: boolean;
  gen?: boolean;
  master00?: boolean;
  master12?: boolean;
  protocol1?: boolean;
  protocol3?: boolean;
  complete?: boolean;
}

export declare class EspDevice extends EventTarget {
  port: unknown;
  info: EspDeviceInfo | null;
  attached: boolean;
  attaching: boolean;
  readEnded: boolean;
  onAdapterFrame: ((payload: Uint8Array) => void) | null;
  heardAt: number;
  readAt: number;
  baudRate: number;

  static available(): boolean;
  static isWebUsbFallback(): boolean;
  static requestPort(): Promise<unknown>;
  static getPorts(): Promise<Array<{ getInfo?: () => { usbVendorId?: number; usbProductId?: number } }>>;

  open(port: unknown): Promise<void>;
  close(): Promise<unknown>;
  command(text: string, timeoutMs?: number): Promise<string[]>;
  keyStatus(): Promise<KeyStatusFlags>;
  storeKeys(keys: Record<string, string>): Promise<string[]>;
  sendAdapter(payload: Uint8Array): Promise<void>;
}

export declare const ESP_FILTERS: readonly { usbVendorId: number }[];
export declare function reopenPort(previous: unknown, attempts?: number): Promise<EspDevice | null>;
