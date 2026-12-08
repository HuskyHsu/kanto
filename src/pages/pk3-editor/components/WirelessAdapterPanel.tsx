import { EspDevice, reopenPort, type EspDeviceInfo, type KeyStatusFlags } from '@/lib/ldn/esp';
import { flashBridge } from '@/lib/ldn/flash-esp';
import { parseProdKeys } from '@/lib/ldn/keys';
import { loadManifest, type FirmwareManifest } from '@/lib/ldn/manifest';
import { cn } from '@/lib/utils';
import { AlertCircle, CheckCircle2, Cpu, KeyRound, Radio, Unplug, Upload } from 'lucide-react';
import { useRef, useState } from 'react';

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
  const [statusText, setStatusText] = useState<string | null>(null);
  const [flashProgress, setFlashProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const serialSupported = EspDevice.available();

  const inspectAndNotify = async (dev: EspDevice) => {
    let keys: KeyStatusFlags | null = null;
    try {
      keys = await dev.keyStatus();
    } catch {
      keys = null;
    }
    onConnected(dev, dev.info, keys);
  };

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
      setStatusText('正在連接 ESP32...');
      try {
        await dev.open(port);
        await inspectAndNotify(dev);
        setStatusText(null);
      } catch (openErr) {
        setStatusText(null);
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
          // Keep port reference by prompting flash directly when firmware is missing/unresponsive
          setError(
            `偵測不到橋接韌體或無法握手（${msg}${detail ? `：${detail}` : ''}）。若這是全新開發板，請直接點擊「燒錄橋接韌體」。`,
          );
          onConnected(Object.assign(dev, { port }), null, null);
        }
      }
    } catch (err) {
      if ((err as { name?: string })?.name !== 'NotFoundError') {
        setError(err instanceof Error ? err.message : '無法開啟序列埠裝置。');
      }
    } finally {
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
      setBusy(false);
    }
  };

  const isReady = Boolean(device?.attached && deviceInfo && keyStatus?.complete);

  return (
    <div className='overflow-hidden rounded-2xl border-2 border-[#34925e] bg-white shadow-[3px_3px_0_0_rgba(52,146,94,0.18)]'>
      <div className='flex flex-wrap items-center justify-between gap-2 border-b border-teal-100 bg-slate-900 px-4 py-3 text-white'>
        <div className='flex items-center gap-2'>
          <Radio className={cn('h-4 w-4', isReady ? 'text-emerald-400' : 'text-amber-400')} />
          <span className='font-press-start text-[11px]'>WIRELESS ADAPTER</span>
          <span className='text-xs text-slate-300'>ESP32 無線橋接器</span>
        </div>

        <div className='flex items-center gap-2'>
          {isReady && (
            <span className='inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300'>
              <CheckCircle2 className='h-3.5 w-3.5' />
              已就緒 ({deviceInfo?.chip})
            </span>
          )}
          {!device ? (
            <button
              type='button'
              disabled={!serialSupported || busy}
              onClick={handleConnect}
              className='inline-flex items-center gap-1.5 rounded-lg bg-[#0d9488] px-3 py-1.5 text-xs font-bold text-white hover:bg-teal-600 disabled:opacity-40'
            >
              <Cpu className='h-3.5 w-3.5' />
              連接 ESP32
            </button>
          ) : (
            <button
              type='button'
              disabled={busy}
              onClick={handleDisconnect}
              className='inline-flex items-center gap-1 rounded-lg border border-slate-600 bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-700'
            >
              <Unplug className='h-3.5 w-3.5' />
              斷開
            </button>
          )}
        </div>
      </div>

      <div className='space-y-3 p-4'>
        {!serialSupported && (
          <div className='rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800'>
            目前瀏覽器不支援 Web Serial API（請使用電腦版 Chrome / Edge，或 Android Chrome 148+）。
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
            <button
              type='button'
              disabled={busy}
              onClick={handleFlash}
              className='text-[11px] font-medium text-slate-400 underline hover:text-slate-600'
            >
              重新燒錄韌體
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
