import type { EspDevice } from '@/lib/ldn/esp';
import { parse as parseLdnPk3 } from '@/lib/ldn/trade/pk3';
import { CancelledError, TradeSession, type TradeEvent } from '@/lib/ldn/trade/session';
import { parsePk3 } from '@/lib/pk3/parser';
import { hexToBytes } from '@/lib/storage/pk3BoxStorage';
import { cn } from '@/lib/utils';
import type { Pokemon } from '@/types/pokemon';
import { ArrowLeftRight, CheckCircle2, Download, Loader2, Radio, Sparkles, XCircle } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';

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
  const abortRef = useRef<AbortController | null>(null);
  const sessionRef = useRef<TradeSession | null>(null);

  const [inSession, setInSession] = useState(false);
  const [phaseMessage, setPhaseMessage] = useState<string>(
    '請先連接並設定好 ESP32 無線轉接器，再進入 2F 交換中心。',
  );
  const [opponentName, setOpponentName] = useState<string>('');
  const [opponentParty, setOpponentParty] = useState<(OpponentMonSummary | null)[]>([]);
  const [inTradeMenu, setInTradeMenu] = useState(false);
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

  const handleEvent = (ev: TradeEvent) => {
    switch (ev.event) {
      case 'phase':
        setPhaseMessage(ev.message);
        break;
      case 'room':
        setPhaseMessage('已進入 Switch 交換中心，請在 Switch 上走向交換桌坐下。');
        break;
      case 'menu':
        setInTradeMenu(true);
        setIsTradingAnim(false);
        setPhaseMessage('交換選單已開啟！請點選我方要送出的寶可夢。');
        break;
      case 'trading':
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
            };
          } catch {
            return null;
          }
        });
        setOpponentParty(mapped);
        break;
      }
      case 'received': {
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
            `交換成功！已收到 ${base?.name.zh ?? `#${doc.readOnly.nationalId}`}（Lv.${doc.readOnly.level}），存入隊伍格 #${ev.slot + 1}。`,
          );
        } catch {
          setPhaseMessage(`交換成功！已更新隊伍格 #${ev.slot + 1}。`);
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
              開始等待 Switch 連線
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
        <div className='rounded-xl border-2 border-slate-700 bg-slate-900 px-4 py-3 text-xs leading-relaxed text-emerald-100 shadow-inner'>
          <div className='flex items-center gap-2'>
            {inSession && <Loader2 className='h-4 w-4 shrink-0 animate-spin text-emerald-400' />}
            <span className='font-medium'>{phaseMessage}</span>
          </div>
          {!inSession && canEnterRoom && (
            <p className='mt-1 text-[11px] text-slate-400'>
              操作提示：點擊「開始等待 Switch 連線」後，在 Switch《火紅／葉綠》前往寶可夢中心 2 樓「直接連接角落 → 交換中心」並擔任房主。
            </p>
          )}
        </div>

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
                <div className='grid grid-cols-2 gap-2'>
                  {opponentParty.map((mon, idx) =>
                    mon ? (
                      <div
                        key={idx}
                        className='flex items-center gap-2 rounded-lg border border-slate-200 bg-white p-2'
                      >
                        <img
                          src={`${import.meta.env.BASE_URL}images/pmIcon/${mon.species}.png`}
                          alt={mon.name}
                          className='h-9 w-9 object-contain'
                          style={{ imageRendering: 'pixelated' }}
                        />
                        <div className='min-w-0'>
                          <div className='flex items-center gap-1 truncate text-xs font-bold text-slate-800'>
                            {mon.name}
                            {mon.isShiny && <Sparkles className='h-3 w-3 text-amber-500' />}
                          </div>
                          <div className='text-[10px] text-slate-500'>Lv.{mon.level}</div>
                        </div>
                      </div>
                    ) : null,
                  )}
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

              <div className='grid grid-cols-2 gap-2'>
                {parsedParty.map((doc, idx) => {
                  if (!doc) return null;
                  const base = pokemonMap.get(doc.readOnly.nationalId);
                  return (
                    <button
                      key={idx}
                      type='button'
                      disabled={!inTradeMenu || isTradingAnim}
                      onClick={() => sessionRef.current?.offerSlot(idx)}
                      className={cn(
                        'flex items-center gap-2 rounded-lg border bg-white p-2 text-left transition-all',
                        inTradeMenu && !isTradingAnim
                          ? 'cursor-pointer border-teal-300 hover:border-[#0d9488] hover:bg-teal-50'
                          : 'cursor-not-allowed border-slate-200 opacity-60',
                      )}
                    >
                      <img
                        src={`${import.meta.env.BASE_URL}images/pmIcon/${doc.readOnly.nationalId}.png`}
                        alt={base?.name.zh ?? `#${doc.readOnly.nationalId}`}
                        className='h-9 w-9 object-contain'
                        style={{ imageRendering: 'pixelated' }}
                      />
                      <div className='min-w-0'>
                        <div className='truncate text-xs font-bold text-slate-800'>
                          {base?.name.zh ?? `#${doc.readOnly.nationalId}`}
                        </div>
                        <div className='text-[10px] text-[#0d9488]'>Lv.{doc.readOnly.level}</div>
                      </div>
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
