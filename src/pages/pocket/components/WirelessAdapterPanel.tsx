import {
  ESP_FILTERS,
  EspDevice,
  reopenPort,
  type EspDeviceInfo,
  type KeyStatusFlags,
} from '@/lib/ldn/esp';
import { flashBridge } from '@/lib/ldn/flash-esp';
import { parseProdKeys } from '@/lib/ldn/keys';
import { loadManifest, type FirmwareManifest } from '@/lib/ldn/manifest';
import { cn } from '@/lib/utils';
import { AlertCircle, CheckCircle2, Cpu, KeyRound, Loader2, Radio, Unplug, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface WirelessAdapterPanelProps {
  device: EspDevice | null;
  deviceInfo: EspDeviceInfo | null;
  keyStatus: KeyStatusFlags | null;
  onConnected: (device: EspDevice, info: EspDeviceInfo | null, keys: KeyStatusFlags | null) => void;
  onDisconnected: () => void;
  onKeyStatusUpdated: (keys: KeyStatusFlags) => void;
}

export function WirelessAdapterPanel({
  device,
  deviceInfo,
  keyStatus,
  onConnected,
  onDisconnected,
  onKeyStatusUpdated,
}: WirelessAdapterPanelProps) {
  const keyInputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [statusText, setStatusText] = useState<string | null>(null);
  const [flashProgress, setFlashProgress] = useState<number | null>(null);
  const [restarting, setRestarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const autoTriedRef = useRef(false);

  const serialSupported = EspDevice.available();
  const webUsbFallback = EspDevice.isWebUsbFallback();

  const inspectAndNotify = async (dev: EspDevice) => {
    let keys: KeyStatusFlags | null = null;
    try {
      keys = await dev.keyStatus();
    } catch {
      keys = null;
    }
    onConnected(dev, dev.info, keys);
  };

  // Track ESP32 restart/reattach/disconnect events (e.g. when Switch leaves a room)
  useEffect(() => {
    if (!device) return;
    const onRestarted = () => setRestarting(true);
    const onReattached = () => setRestarting(false);
    const onFailed = (ev: Event) => {
      setRestarting(false);
      const detail = (ev as CustomEvent<unknown>).detail;
      setError(detail instanceof Error ? detail.message : '無線轉接器重連失敗，請重新插拔 ESP32。');
    };
    const onDisconnected = () => {
      setRestarting(false);
      onDisconnected();
    };
    device.addEventListener('restarted', onRestarted);
    device.addEventListener('reattached', onReattached);
    device.addEventListener('failed', onFailed);
    device.addEventListener('disconnected', onDisconnected);
    return () => {
      device.removeEventListener('restarted', onRestarted);
      device.removeEventListener('reattached', onReattached);
      device.removeEventListener('failed', onFailed);
      device.removeEventListener('disconnected', onDisconnected);
    };
  }, [device]);

  // Auto-reconnect previously authorized ESP32 port once on mount
  useEffect(() => {
    if (!serialSupported || device || autoTriedRef.current) return;
    autoTriedRef.current = true;

    const allowedVendors = new Set(ESP_FILTERS.map((f) => f.usbVendorId));
    EspDevice.getPorts()
      .then(async (ports) => {
        const matched = ports.find((p) => {
          const vid = p.getInfo?.()?.usbVendorId;
          return typeof vid === 'number' && allowedVendors.has(vid);
        });
        if (!matched) return;
        setBusy(true);
        setConnecting(true);
        const dev = new EspDevice();
        try {
          await dev.open(matched);
          await inspectAndNotify(dev);
        } catch {
          await dev.close().catch(() => {});
        } finally {
          setConnecting(false);
          setBusy(false);
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleConnect = async () => {
    setError(null);
    setStatusText(null);
    setBusy(true);
    try {
      if (device) {
        await device.close().catch(() => {});
      }
      const port = await EspDevice.requestPort();
      const dev = new EspDevice();
      setConnecting(true);
      try {
        await dev.open(port);
        await inspectAndNotify(dev);
      } catch (openErr) {
        const bootLog = (dev as unknown as { bootText?: string }).bootText?.trim();
        console.warn('[ESP32] connect failed:', openErr, bootLog ? `\nbootText:\n${bootLog}` : '');
        await dev.close().catch(() => {});
        const msg = openErr instanceof Error ? openErr.message : String(openErr);
        const code = (openErr as { code?: string })?.code;
        const detail = (openErr as { detail?: string })?.detail;
        if (code === 'port-busy') {
          setError(
            `序列埠目前仍被佔用（${msg}）。若剛才曾熱重載或未正常斷開，請重新整理頁面（F5）後再按「連接 ESP32」（韌體已存在，無須重燒）。`,
          );
        } else {
          const debugPort = (port as { getDebugInfo?: () => Record<string, unknown> })?.getDebugInfo?.();
          const cleanBoot = bootLog ? bootLog.replace(/\s+/g, ' ') : '';
          const bootPreview =
            cleanBoot.length > 160
              ? `${cleanBoot.slice(0, 80)} ... ${cleanBoot.slice(-80)}`
              : cleanBoot;
          const debugParts = [
            debugPort ? `USB=${JSON.stringify(debugPort)}` : null,
            bootPreview ? `boot="${bootPreview}"` : null,
          ].filter(Boolean);
          // Keep port reference by prompting flash directly when firmware is missing/unresponsive
          setError(
            `偵測不到橋接韌體或無法握手（${msg}${detail ? `：${detail}` : ''}）。${debugParts.length ? ` [${debugParts.join(' | ')}]` : ''} 若這是全新開發板，請直接點擊「燒錄橋接韌體」。`,
          );
          onConnected(Object.assign(dev, { port }), null, null);
        }
      }
    } catch (err) {
      if ((err as { name?: string })?.name !== 'NotFoundError') {
        setError(err instanceof Error ? err.message : '無法開啟序列埠裝置。');
      }
    } finally {
      setConnecting(false);
      setBusy(false);
    }
  };

  const handleDisconnect = async () => {
    setError(null);
    setStatusText(null);
    if (device) {
      await device.close().catch(() => {});
    }
    onDisconnected();
  };

  const handleFlash = async () => {
    setError(null);
    setBusy(true);
    setFlashProgress(0);
    try {
      const port = device?.port ?? (await EspDevice.requestPort());
      if (device) {
        await device.close().catch(() => {});
      }
      const manifestUrl = `${import.meta.env.BASE_URL}firmware/manifest.json`;
      const manifest: FirmwareManifest = await loadManifest(manifestUrl);
      const res = await flashBridge(port, manifest, {
        onStatus: (msg) => setStatusText(msg),
        onProgress: (p) => setFlashProgress(p),
      });
      setStatusText(`燒錄完成（${res.chip} v${res.version}），正在重新連線...`);
      setFlashProgress(null);
      const freshDev = await reopenPort(port);
      if (!freshDev) {
        throw new Error('韌體已燒錄完成，但重新連線逾時，請按一下開發板上的 RESET 鍵或重新插拔後再按「連接 ESP32」。');
      }
      await inspectAndNotify(freshDev);
      setStatusText(null);
    } catch (err) {
      setStatusText(null);
      setError(err instanceof Error ? err.message : '韌體燒錄失敗，請確認已按住 BOOT 鍵進入下載模式或已安裝驅動。');
    } finally {
      setFlashProgress(null);
      setBusy(false);
    }
  };

  const handleProdKeysFile = async (file: File) => {
    if (!device || !device.attached) return;
    setError(null);
    setBusy(true);
    try {
      const text = await file.text();
      const parsed = parseProdKeys(text);
      if (parsed.missing.length > 0 || parsed.malformed.length > 0) {
        throw new Error(
          `prod.keys 缺少必要欄位：${[...parsed.missing, ...parsed.malformed].join(', ')}`,
        );
      }
      setStatusText('正在將 LDN 金鑰寫入 ESP32 NVS...');
      const rejected = await device.storeKeys(parsed.keys);
      if (rejected.length > 0) {
        throw new Error(`部分金鑰寫入失敗：${rejected.join(', ')}`);
      }
      const nextStatus = await device.keyStatus();
      onKeyStatusUpdated(nextStatus);
      setStatusText(null);
    } catch (err) {
      setStatusText(null);
      setError(err instanceof Error ? err.message : '寫入金鑰失敗。');
    } finally {
      setConnecting(false);
      setBusy(false);
    }
  };

  const isReady = Boolean(device?.attached && deviceInfo && keyStatus?.complete);
  const showCompactReady = isReady && !busy && !statusText && !error;
  const hasBody =
    !showCompactReady &&
    (!serialSupported ||
      Boolean(statusText) ||
      Boolean(error) ||
      Boolean(device && !deviceInfo) ||
      Boolean(device?.attached && deviceInfo && !keyStatus?.complete));

  return (
    <div className='overflow-hidden rounded-2xl border-2 border-[#34925e] bg-white shadow-[3px_3px_0_0_rgba(52,146,94,0.18)]'>
      <div
        className={cn(
          'flex min-h-[48px] flex-wrap items-center justify-between gap-2 px-4 py-2 transition-colors',
          showCompactReady ? 'bg-emerald-50/90 text-emerald-950' : 'bg-[#dcf1f1]/70 text-[#115e59]',
        )}
      >
        <div className='flex items-center gap-2 text-xs'>
          {showCompactReady ? (
            restarting ? (
              <>
                <Loader2 className='h-4 w-4 shrink-0 animate-spin text-amber-600' />
                <span className='font-semibold text-amber-800'>
                  Switch 已離房，正在重置無線轉接器，請稍候...
                </span>
              </>
            ) : (
              <>
                <CheckCircle2 className='h-4 w-4 shrink-0 text-emerald-600' />
                <span className='font-bold text-emerald-800'>無線轉接器已就緒</span>
                <span className='text-emerald-700/75'>
                  ({deviceInfo?.chip} · v{deviceInfo?.version})
                </span>
              </>
            )
          ) : connecting ? (
            <>
              <Loader2 className='h-4 w-4 shrink-0 animate-spin text-[#0d9488]' />
              <span className='font-bold text-[#115e59]'>ESP32 無線轉接器</span>
              <span className='text-[#0d9488]'>（連線中...）</span>
            </>
          ) : (
            <>
              <Radio className={cn('h-4 w-4 shrink-0', isReady ? 'text-emerald-600' : 'text-amber-500')} />
              <span className='font-bold text-[#115e59]'>ESP32 無線轉接器</span>
              <span className='text-slate-500'>{device ? '（設定中）' : '（未連線）'}</span>
              {webUsbFallback && (
                <span className='rounded bg-white/90 px-1.5 py-0.5 text-[10px] font-semibold text-[#0d9488] ring-1 ring-teal-300/80'>
                  WebUSB
                </span>
              )}
            </>
          )}
        </div>

        <div className='flex items-center gap-2'>
          {showCompactReady && (
            <button
              type='button'
              disabled={busy || restarting}
              onClick={handleFlash}
              className='text-[11px] font-medium text-slate-500 underline hover:text-slate-700 disabled:opacity-40'
            >
              重燒韌體
            </button>
          )}
          {!device ? (
            <button
              type='button'
              disabled={!serialSupported || busy}
              onClick={handleConnect}
              className='inline-flex items-center gap-1.5 rounded-lg border border-transparent bg-[#0d9488] px-3 py-1 text-xs font-bold text-white shadow-2xs hover:bg-[#115e59] disabled:opacity-40'
            >
              {connecting ? (
                <Loader2 className='h-3.5 w-3.5 animate-spin' />
              ) : (
                <Cpu className='h-3.5 w-3.5' />
              )}
              {connecting ? '連線中...' : '連接 ESP32'}
            </button>
          ) : (
            <button
              type='button'
              disabled={busy}
              onClick={handleDisconnect}
              className='inline-flex items-center gap-1 rounded-lg border border-teal-300 bg-white px-2.5 py-1 text-xs font-semibold text-[#115e59] hover:bg-teal-50'
            >
              <Unplug className='h-3.5 w-3.5' />
              斷開
            </button>
          )}
        </div>
      </div>

      {hasBody && (
        <div className='space-y-3 border-t border-teal-100 bg-white p-4'>
        {!serialSupported && (
          <div className='rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800'>
            目前瀏覽器不支援 Web Serial / WebUSB API（請使用電腦版 Chrome / Edge，或 Android 版 Chrome）。
          </div>
        )}

        {statusText && (
          <div className='rounded-xl border border-teal-200 bg-teal-50 p-3 text-xs font-medium text-[#115e59]'>
            {statusText}
            {flashProgress !== null && (
              <div className='mt-2 h-2 w-full overflow-hidden rounded-full bg-teal-200'>
                <div
                  className='h-full bg-[#0d9488] transition-all'
                  style={{ width: `${Math.round(flashProgress * 100)}%` }}
                />
              </div>
            )}
          </div>
        )}

        {error && (
          <div className='flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800'>
            <AlertCircle className='mt-0.5 h-4 w-4 shrink-0 text-red-600' />
            <span>{error}</span>
          </div>
        )}

        {/* Step 1: Firmware flash if needed */}
        {device && !deviceInfo && (
          <div className='flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3'>
            <div className='text-xs text-slate-700'>
              <p className='font-bold'>尚未偵測到 LDN 橋接韌體</p>
              <p className='text-slate-500'>首次使用請點擊右側按鈕將韌體寫入 ESP32（支援自動降速重試）。</p>
            </div>
            <button
              type='button'
              disabled={busy}
              onClick={handleFlash}
              className='rounded-lg bg-[#0d9488] px-3 py-2 text-xs font-bold text-white hover:bg-[#115e59] disabled:opacity-40'
            >
              燒錄橋接韌體
            </button>
          </div>
        )}

        {/* Step 2: prod.keys upload if needed */}
        {device?.attached && deviceInfo && !keyStatus?.complete && (
          <div className='flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3'>
            <div className='flex items-start gap-2 text-xs text-amber-900'>
              <KeyRound className='mt-0.5 h-4 w-4 shrink-0 text-amber-600' />
              <div>
                <p className='font-bold'>需要寫入 Switch LDN 金鑰（僅首次設定）</p>
                <p className='text-amber-700'>
                  請選擇你的 <code className='font-mono font-semibold'>prod.keys</code>，僅於本地提取 4 把金鑰存入 ESP32 Flash。
                </p>
              </div>
            </div>
            <input
              ref={keyInputRef}
              type='file'
              accept='.keys,*/*'
              className='hidden'
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleProdKeysFile(f);
                e.target.value = '';
              }}
            />
            <button
              type='button'
              disabled={busy}
              onClick={() => keyInputRef.current?.click()}
              className='inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-2 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-40'
            >
              <Upload className='h-3.5 w-3.5' />
              匯入 prod.keys
            </button>
          </div>
        )}

        {/* Ready summary */}
        {isReady && (
          <div className='flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600'>
            <span>
              晶片：<strong className='text-slate-800'>{deviceInfo?.chip}</strong> · 韌體 v
              {deviceInfo?.version} · 金鑰已寫入 NVS
            </span>
          </div>
        )}
        </div>
      )}
    </div>
  );
}
