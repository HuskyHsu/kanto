import { useLanguage } from '@/contexts/LanguageContext';
import { getGen3Item } from '@/data/gen3/items';
import type { EspDevice } from '@/lib/ldn/esp';
import { parse as parseLdnPk3 } from '@/lib/ldn/trade/pk3';
import { CancelledError, TradeSession, type TradeEvent } from '@/lib/ldn/trade/session';
import { parsePk3 } from '@/lib/pk3/parser';
import { hexToBytes } from '@/lib/storage/pk3BoxStorage';
import { cn } from '@/lib/utils';
import type { Pokemon } from '@/types/pokemon';
import { ArrowLeftRight, CheckCircle2, Download, Loader2, Radio, Sparkles, XCircle } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

interface TradeCenterViewProps {
  device: EspDevice | null;
  isAdapterReady: boolean;
  partyHex: (string | null)[];
  autoDownloadReceived: boolean;
  pokemonList: Pokemon[];
  onToggleAutoDownload: (next: boolean) => void;
  onTradeReceived: (slot: number, receivedPk3Bytes: Uint8Array) => void;
  onSelectForEdit: (slot: number) => void;
}

interface OpponentMonSummary {
  slot: number;
  species: number;
  name: string;
  level: number;
  isShiny: boolean;
  isEgg: boolean;
  gender: number; // 0=male, 1=female, 2=none
  heldItem: number;
}

const PHASE_MESSAGE_ZH: Record<string, string> = {
  'Waiting for the board to find the room': '正在透過 ESP32 搜尋 Switch 交換房間...',
  'The board is looking for a FireRed or LeafGreen room. Open the Trade Center on the Switch as the group leader.':
    'ESP32 正在搜尋《火紅／葉綠》房間，請在 Switch 依下方步驟開房（擔任房主）。',
  'The board hears a Switch\'s room but cannot read it: the keys it holds do not match. Replace the keys in step 1 with a prod.keys from your own Switch.':
    '偵測到 Switch 房間但無法解密：請確認匯入的 prod.keys 來自這台 Switch 本身。',
  'The board is not looking for a room. Unplug it and plug it back in.':
    'ESP32 未在搜尋房間，請重新插拔 ESP32 後再試一次。',
  'The board is joining the Switch’s room.': 'ESP32 正在加入 Switch 的交換房間...',
  'In the room. Waiting for it to be offered for trading.':
    '已連線至交換房間，請在 Switch 上確認進入並走向交換桌坐下。',
  'In the room, joining the trade.': '正在進入交換畫面...',
  'Reaching the trade pool': '正在準備交換連線...',
};

function formatPhaseMessage(message: string): string {
  return PHASE_MESSAGE_ZH[message] ?? message;
}

export function TradeCenterView({
  device,
  isAdapterReady,
  partyHex,
  autoDownloadReceived,
  pokemonList,
  onToggleAutoDownload,
  onTradeReceived,
  onSelectForEdit,
}: TradeCenterViewProps) {
  const { displayLanguage } = useLanguage();
  const abortRef = useRef<AbortController | null>(null);
  const sessionRef = useRef<TradeSession | null>(null);

  const [inSession, setInSession] = useState(false);
  const [phaseMessage, setPhaseMessage] = useState<string>(
    '請先連接並設定好 ESP32 無線轉接器，再進入 2F 交換中心。',
  );
  const [opponentName, setOpponentName] = useState<string>('');
  const [opponentParty, setOpponentParty] = useState<(OpponentMonSummary | null)[]>([]);
  const [inTradeMenu, setInTradeMenu] = useState(false);
  const [offeredSlot, setOfferedSlot] = useState<number | null>(null);
  const [isTradingAnim, setIsTradingAnim] = useState(false);
  const [lastReceived, setLastReceived] = useState<{
    slot: number;
    nationalId: number;
    nameZh: string;
    level: number;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pokemonMap = useMemo(
    () => new Map(pokemonList.map((p) => [p.pid, p])),
    [pokemonList],
  );

  const parsedParty = useMemo(
    () =>
      partyHex.map((hex) => {
        if (!hex) return null;
        try {
          return parsePk3(hexToBytes(hex));
        } catch {
          return null;
        }
      }),
    [partyHex],
  );

  const partyCount = parsedParty.filter(Boolean).length;
  const canEnterRoom = isAdapterReady && partyCount >= 2;

  // Abort active trade session if user switches tabs or leaves /pocket
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const handleEvent = (ev: TradeEvent) => {
    switch (ev.event) {
      case 'phase':
        setPhaseMessage(formatPhaseMessage(ev.message));
        break;
      case 'room':
        setPhaseMessage('已進入 Switch 交換中心，請在 Switch 上走向交換桌坐下。');
        break;
      case 'menu':
        setInTradeMenu(true);
        setOfferedSlot(null);
        setIsTradingAnim(false);
        setPhaseMessage('交換選單已開啟！請點選我方要送出的寶可夢。');
        break;
      case 'offer':
        if (ev.taken) {
          setOfferedSlot(ev.slot);
          setPhaseMessage(`已選定送出 #${ev.slot + 1}，等待 Switch 確認交換…`);
        }
        break;
      case 'declining':
        if (ev.value) {
          setOfferedSlot(null);
        }
        break;
      case 'trading':
        setInTradeMenu(false);
        setIsTradingAnim(true);
        setPhaseMessage('正在進行通信交換中… 請勿關閉視窗或拔除 ESP32！');
        break;
      case 'opponent_party': {
        setOpponentName(ev.name || 'Switch 訓練家');
        const mapped = ev.party.map((bytes, slot) => {
          if (!bytes) return null;
          try {
            const pk = parseLdnPk3(bytes);
            const base = pokemonMap.get(pk.species);
            return {
              slot,
              species: pk.species,
              name: pk.isEgg ? '蛋' : base?.name.zh ?? pk.speciesName,
              level: pk.level,
              isShiny: pk.isShiny,
              isEgg: pk.isEgg,
              gender: pk.gender,
              heldItem: pk.heldItem,
            };
          } catch {
            return null;
          }
        });
        setOpponentParty(mapped);
        break;
      }
      case 'received': {
        setInTradeMenu(false);
        setOfferedSlot(null);
        setIsTradingAnim(false);
        onTradeReceived(ev.slot, ev.pk3);
        try {
          const doc = parsePk3(ev.pk3);
          const base = pokemonMap.get(doc.readOnly.nationalId);
          setLastReceived({
            slot: ev.slot,
            nationalId: doc.readOnly.nationalId,
            nameZh: base?.name.zh ?? `#${doc.readOnly.nationalId}`,
            level: doc.readOnly.level,
          });
          setPhaseMessage(
            `交換成功！已收到 ${base?.name.zh ?? `#${doc.readOnly.nationalId}`}（Lv.${doc.readOnly.level}），正在等待 Switch 存檔同步…`,
          );
        } catch {
          setPhaseMessage(`交換成功！已更新隊伍格 #${ev.slot + 1}，正在等待 Switch 存檔同步…`);
        }
        break;
      }
    }
  };

  const startSession = async () => {
    if (!device || !canEnterRoom) return;
    setError(null);
    setLastReceived(null);
    setOpponentParty([]);
    setInTradeMenu(false);
    setOfferedSlot(null);
    setIsTradingAnim(false);
    setInSession(true);

    const controller = new AbortController();
    abortRef.current = controller;

    const partyBuffers = partyHex.map((hex) => (hex ? hexToBytes(hex) : null));
    const session = new TradeSession({
      device,
      party: partyBuffers,
      selected: 0,
      emit: handleEvent,
    });
    sessionRef.current = session;

    try {
      await session.run(controller.signal);
    } catch (err) {
      if (!(err instanceof CancelledError)) {
        setError(err instanceof Error ? err.message : '交換連線中斷。');
      }
    } finally {
      sessionRef.current = null;
      abortRef.current = null;
      setInSession(false);
      setInTradeMenu(false);
      setOfferedSlot(null);
      setIsTradingAnim(false);
    }
  };

  const stopSession = () => {
    abortRef.current?.abort();
  };

  return (
    <div className='overflow-hidden rounded-2xl border-2 border-[#34925e] bg-white shadow-[3px_3px_0_0_rgba(52,146,94,0.18)]'>
      {/* 2F Trade Center Header */}
      <div className='flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#34925e]/20 bg-linear-to-r from-emerald-50 to-teal-50 px-4 py-3'>
        <div className='flex items-center gap-2'>
          <ArrowLeftRight className='h-4 w-4 text-[#0d9488]' />
          <h2 className='text-sm font-bold text-[#115e59] sm:text-base'>
            寶可夢中心 2F · Switch 交換中心
          </h2>
        </div>

        <div className='flex items-center gap-3'>
          <label className='inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-700'>
            <input
              type='checkbox'
              checked={autoDownloadReceived}
              onChange={(e) => onToggleAutoDownload(e.target.checked)}
              className='h-4 w-4 rounded border-slate-300 accent-[#0d9488]'
            />
            <Download className='h-3.5 w-3.5 text-[#0d9488]' />
            收到自動下載 .pk3
          </label>

          {!inSession ? (
            <button
              type='button'
              disabled={!canEnterRoom}
              onClick={startSession}
              className='inline-flex items-center gap-1.5 rounded-xl bg-[#0d9488] px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#115e59] disabled:cursor-not-allowed disabled:opacity-40'
            >
              <Radio className='h-3.5 w-3.5' />
              {isAdapterReady && partyCount < 2
                ? `需至少 2 隻寶可夢 (${partyCount}/2)`
                : '開始等待 Switch 連線'}
            </button>
          ) : (
            <button
              type='button'
              onClick={stopSession}
              className='inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100'
            >
              <XCircle className='h-3.5 w-3.5' />
              離開交換室
            </button>
          )}
        </div>
      </div>

      <div className='space-y-4 p-4'>
        {/* GBA Dialogue Box */}
        <div className='flex min-h-[54px] items-center rounded-xl border-2 border-slate-700 bg-slate-900 px-4 py-2.5 text-xs leading-relaxed text-emerald-100 shadow-inner'>
          <div className='flex items-center gap-2'>
            {inSession && <Loader2 className='h-4 w-4 shrink-0 animate-spin text-emerald-400' />}
            <span className='font-medium'>
              {!inSession && !lastReceived
                ? !isAdapterReady
                  ? '請先連接並設定好 ESP32 無線轉接器，再進入 2F 交換中心。'
                  : partyCount < 2
                    ? `同行隊伍目前只有 ${partyCount} 隻，進入 2F 交換中心至少需要 2 隻寶可夢。`
                    : '無線轉接器已就緒！點擊「開始等待 Switch 連線」後依下方步驟開房。'
                : phaseMessage}
            </span>
          </div>
        </div>

        {/* Switch Host Step-by-Step Guide (collapsible, synced with displayLanguage) */}
        <details className='group rounded-xl border border-teal-200 bg-teal-50/50 text-xs text-slate-700'>
          <summary className='flex cursor-pointer select-none items-center justify-between gap-2 px-3.5 py-2.5 font-bold text-[#115e59] hover:bg-teal-50'>
            <span>
              Switch《火紅／葉綠》2F 開房操作步驟（{displayLanguage === 'ja' ? '日文版' : '英文版'}）
            </span>
            <span className='text-[11px] font-medium text-teal-700 group-open:hidden'>展開說明 ▾</span>
            <span className='hidden text-[11px] font-medium text-teal-700 group-open:inline'>收合 ▴</span>
          </summary>

          <div className='border-t border-teal-200/70 px-3.5 py-3'>

          {displayLanguage === 'ja' ? (
            <ol className='list-decimal space-y-1.5 pl-4 leading-relaxed'>
              <li>
                <strong>前置準備</strong>：Switch 需已取得「ポケモンずかん（圖鑑）」且隊伍至少有{' '}
                <strong>2 隻</strong>寶可夢；本網頁先按右上角「<strong>開始等待 Switch 連線</strong>」。
              </li>
              <li>
                <strong>前往 2F 右側櫃台</strong>：進入寶可夢中心 2 樓，找<strong>最右側</strong>的「
                <code className='rounded bg-white px-1 font-mono font-bold text-[#115e59]'>
                  ダイレクトコーナー
                </code>
                」（直接連接角落）服務員對話（<em>不要</em>選最左側的ユニオンルーム）。
              </li>
              <li>
                <strong>選擇交換中心（第 1 個選項）</strong>：點選{' '}
                <code className='rounded bg-white px-1 font-mono font-bold text-[#115e59]'>
                  1. トレードセンター
                </code>
                （第 2 個是コロシアム對戰）。
              </li>
              <li>
                <strong>確認存檔（第 1 個選項）</strong>：系統詢問是否寫入紀錄時，選{' '}
                <code className='rounded bg-white px-1 font-mono font-bold text-[#115e59]'>
                  1. はい
                </code>
                。
              </li>
              <li>
                <strong>擔任房主（第 2 個選項）</strong>：出現組隊選單時，選{' '}
                <code className='rounded bg-white px-1 font-mono font-bold text-[#115e59]'>
                  2. リーダーになる
                </code>
                （成為隊長／開房；第 1 個「グループにはいる」是由本網頁 ESP32 自動加入，請勿點選）。
              </li>
              <li>
                <strong>同意連線並坐下交換</strong>：幾秒後畫面會顯示有人加入房間，按 A 鍵並選{' '}
                <code className='rounded bg-white px-1 font-mono font-bold text-[#115e59]'>
                  1. はい
                </code>
                確認開始；進入房間後走到<strong>中央交換桌旁坐下</strong>，即可在本網頁點選要送出的寶可夢。
              </li>
            </ol>
          ) : (
            <ol className='list-decimal space-y-1.5 pl-4 leading-relaxed'>
              <li>
                <strong>Prerequisites</strong>: Make sure you have the Pokédex and at least{' '}
                <strong>2 Pokémon</strong> in your Switch party, then click{' '}
                <strong>「開始等待 Switch 連線」</strong> at the top-right first.
              </li>
              <li>
                <strong>Go to the 2F Right Counter</strong>: Go upstairs in any Pokémon Center and
                talk to the <strong>rightmost</strong> attendant at the{' '}
                <code className='rounded bg-white px-1 font-mono font-bold text-[#115e59]'>
                  DIRECT CORNER
                </code>{' '}
                (do <em>not</em> use the Union Room on the far left).
              </li>
              <li>
                <strong>Select Trade Center (1st option)</strong>: Choose{' '}
                <code className='rounded bg-white px-1 font-mono font-bold text-[#115e59]'>
                  1. TRADE CENTER
                </code>{' '}
                (2nd option is Colosseum).
              </li>
              <li>
                <strong>Save the Game (1st option)</strong>: When prompted to save, choose{' '}
                <code className='rounded bg-white px-1 font-mono font-bold text-[#115e59]'>
                  1. YES
                </code>
                .
              </li>
              <li>
                <strong>Host the Room (2nd option)</strong>: Choose{' '}
                <code className='rounded bg-white px-1 font-mono font-bold text-[#115e59]'>
                  2. BECOME LEADER
                </code>{' '}
                (do <em>not</em> pick 1. JOIN GROUP — the ESP32 on this page will join your room).
              </li>
              <li>
                <strong>Confirm &amp; Sit at the Table</strong>: When the web trainer joins your
                group, press A and choose{' '}
                <code className='rounded bg-white px-1 font-mono font-bold text-[#115e59]'>
                  1. YES
                </code>{' '}
                to enter. Walk up to the <strong>trade table and sit down</strong>, then click a
                Pokémon on this page to offer it.
              </li>
            </ol>
          )}
          </div>
        </details>

        {error && (
          <div className='rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800'>
            {error}
          </div>
        )}

        {lastReceived && (
          <div className='flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3'>
            <div className='flex items-center gap-2 text-xs font-semibold text-emerald-900'>
              <CheckCircle2 className='h-4 w-4 text-emerald-600' />
              <span>
                已接收 {lastReceived.nameZh}（Lv.{lastReceived.level}）至隊伍 #{lastReceived.slot + 1}
              </span>
            </div>
            <button
              type='button'
              onClick={() => onSelectForEdit(lastReceived.slot)}
              className='rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-800'
            >
              立即微調這隻寶可夢
            </button>
          </div>
        )}

        {/* Dual Party Trade View when connected */}
        {inSession && (
          <div className='grid grid-cols-1 gap-4 md:grid-cols-2'>
            {/* Opponent Switch Party */}
            <div className='rounded-xl border border-slate-200 bg-slate-50/70 p-3'>
              <div className='mb-2 flex items-center justify-between text-xs font-bold text-slate-700'>
                <span>對方 Switch 隊伍 {opponentName ? `(${opponentName})` : ''}</span>
              </div>
              {opponentParty.length === 0 ? (
                <div className='py-6 text-center text-xs text-slate-400'>
                  等待對方進入交換中心...
                </div>
              ) : (
                <div className='grid grid-cols-3 gap-1.5 sm:grid-cols-6'>
                  {opponentParty.map((mon, idx) => {
                    if (!mon) return null;
                    const oppItem = mon.heldItem > 0 ? getGen3Item(mon.heldItem) : undefined;
                    const genderSymbol = mon.gender === 0 ? '♂' : mon.gender === 1 ? '♀' : '';
                    return (
                      <div
                        key={idx}
                        title={`${mon.name}${genderSymbol} · Lv.${mon.level}${
                          mon.heldItem > 0 ? ` · 攜帶：${oppItem?.name.zh ?? `#${mon.heldItem}`}` : ''
                        }`}
                        className='group relative aspect-square overflow-hidden rounded-xl border-2 border-slate-200 bg-gradient-to-b from-slate-50/70 to-white'
                      >
                        <div className='flex h-full w-full items-center justify-center'>
                          <img
                            src={`${import.meta.env.BASE_URL}images/pmIcon/${mon.species}.png`}
                            alt={mon.name}
                            className='h-[72%] w-[72%] object-contain drop-shadow-[0_2px_3px_rgba(15,23,42,0.12)]'
                            style={{ imageRendering: 'pixelated' }}
                          />
                        </div>
                        {(mon.isShiny || oppItem) && (
                          <div className='absolute top-1 left-1 flex items-center gap-0.5'>
                            {mon.isShiny && (
                              <span
                                title='異色寶可夢'
                                className='inline-flex shrink-0 rounded-md bg-amber-50/95 p-0.5 shadow-2xs ring-1 ring-amber-200/80 backdrop-blur-xs'
                              >
                                <Sparkles className='h-2.5 w-2.5 text-amber-500' />
                              </span>
                            )}
                            {oppItem && (
                              <span
                                title={`攜帶道具：${oppItem.name.zh}`}
                                className='inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-white/85 shadow-2xs ring-1 ring-amber-200/70 backdrop-blur-xs'
                              >
                                <img
                                  src={`${import.meta.env.BASE_URL}images/gen3Item/${mon.heldItem}.png`}
                                  alt={oppItem.name.zh}
                                  className='h-4 w-4 object-contain'
                                  style={{ imageRendering: 'pixelated' }}
                                />
                              </span>
                            )}
                          </div>
                        )}
                        {genderSymbol && (
                          <span
                            className={cn(
                              'pointer-events-none absolute top-1 right-1.5 text-[11px] font-extrabold',
                              mon.gender === 0 ? 'text-sky-600' : 'text-rose-500',
                            )}
                          >
                            {genderSymbol}
                          </span>
                        )}
                        <span className='pointer-events-none absolute bottom-1 left-1/2 -translate-x-1/2 font-mono text-[11px] font-extrabold tracking-tight text-slate-700 [text-shadow:0_1px_3px_rgba(255,255,255,1),0_0_6px_rgba(255,255,255,0.95)]'>
                          Lv.{mon.level}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Our Party (Click to offer) */}
            <div className='rounded-xl border border-teal-200 bg-teal-50/40 p-3'>
              <div className='mb-2 flex items-center justify-between text-xs font-bold text-[#115e59]'>
                <span>我方送出選擇（點擊送出交換）</span>
                {inTradeMenu && (
                  <button
                    type='button'
                    onClick={() => sessionRef.current?.declineTrade()}
                    className='rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100'
                  >
                    取消 / 離開選單
                  </button>
                )}
              </div>

              <div className='grid grid-cols-3 gap-1.5 sm:grid-cols-6'>
                {parsedParty.map((doc, idx) => {
                  if (!doc) return null;
                  const base = pokemonMap.get(doc.readOnly.nationalId);
                  const pokemonName = base?.name.zh ?? `#${doc.readOnly.nationalId}`;
                  const item = getGen3Item(doc.editable.heldItemId);
                  const itemName = item ? item.name.zh : `#${doc.editable.heldItemId}`;
                  const clickable = inTradeMenu && !isTradingAnim;
                  const isOffered = offeredSlot === idx;

                  return (
                    <button
                      key={idx}
                      type='button'
                      disabled={!clickable}
                      onClick={() => {
                        setOfferedSlot(idx);
                        sessionRef.current?.offerSlot(idx);
                      }}
                      title={`${pokemonName} · Lv.${doc.readOnly.level}${
                        doc.editable.heldItemId > 0 ? ` · 攜帶：${itemName}` : ''
                      }`}
                      className={cn(
                        'group relative aspect-square overflow-hidden rounded-xl border-2 text-left transition-all',
                        isOffered
                          ? 'border-[#0d9488] bg-teal-50 ring-2 ring-[#0d9488]/40 shadow-sm'
                          : clickable
                            ? 'cursor-pointer border-slate-200 bg-gradient-to-b from-slate-50/70 to-white hover:border-[#0d9488] hover:from-teal-50/80 hover:to-emerald-50/60 hover:shadow-sm'
                            : 'cursor-not-allowed border-slate-200 bg-gradient-to-b from-slate-50/70 to-white opacity-60',
                      )}
                    >
                      {isOffered && (
                        <span className='absolute top-1 right-1 z-10 rounded bg-[#0d9488] px-1 py-0.2 text-[9px] font-bold text-white'>
                          已選
                        </span>
                      )}
                      {/* Main Subject: Large Centered Pixel Sprite */}
                      <div className='flex h-full w-full items-center justify-center'>
                        <img
                          src={`${import.meta.env.BASE_URL}images/pmIcon/${doc.readOnly.nationalId}.png`}
                          alt={pokemonName}
                          className={cn(
                            'h-[72%] w-[72%] object-contain drop-shadow-[0_2px_3px_rgba(15,23,42,0.12)] transition-transform duration-150',
                            clickable && 'group-hover:scale-110',
                          )}
                          style={{ imageRendering: 'pixelated' }}
                        />
                      </div>

                      {/* Top-left overlay: Shiny + Held Item Icon */}
                      {(doc.readOnly.isShiny || doc.editable.heldItemId > 0) && (
                        <div className='absolute top-1 left-1 flex items-center gap-0.5'>
                          {doc.readOnly.isShiny && (
                            <span
                              title='異色寶可夢'
                              className='shrink-0 rounded-md bg-amber-50/95 p-0.5 shadow-2xs ring-1 ring-amber-200/80 backdrop-blur-xs'
                            >
                              <Sparkles className='h-2.5 w-2.5 text-amber-500' />
                            </span>
                          )}
                          {doc.editable.heldItemId > 0 && item && (
                            <span
                              title={`攜帶道具：${itemName}`}
                              className='inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-white/85 shadow-2xs ring-1 ring-amber-200/70 backdrop-blur-xs'
                            >
                              <img
                                src={`${import.meta.env.BASE_URL}images/gen3Item/${doc.editable.heldItemId}.png`}
                                alt={itemName}
                                className='h-4 w-4 object-contain'
                                style={{ imageRendering: 'pixelated' }}
                              />
                            </span>
                          )}
                        </div>
                      )}

                      {/* Bottom-center overlay: Level */}
                      <span className='pointer-events-none absolute bottom-1 left-1/2 -translate-x-1/2 font-mono text-[11px] font-extrabold tracking-tight text-[#0f766e] [text-shadow:0_1px_3px_rgba(255,255,255,1),0_0_6px_rgba(255,255,255,0.95)]'>
                        Lv.{doc.readOnly.level}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
