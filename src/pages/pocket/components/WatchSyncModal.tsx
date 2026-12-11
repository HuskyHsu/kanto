import { useLanguage } from '@/contexts/LanguageContext';
import {
  computeDayCareReport,
  packDayCarePayload,
  readFriendshipFromDoc,
  unpackWatchExport,
} from '@/lib/pk3/speciesBundle';
import { fetchPokemonDetail } from '@/services/pokemonService';
import type { Pk3Document } from '@/types/pk3';
import type { DetailedPokemon, Pokemon } from '@/types/pokemon';
import { Check, ClipboardPaste, Copy, Sparkles, Watch, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

export interface WatchSyncCandidate {
  label: string;
  doc: Pk3Document;
}

interface WatchSyncModalProps {
  candidates: WatchSyncCandidate[];
  initialIndex?: number;
  pokemonList: Pokemon[];
  onApplyWatchReturn: (bytes80: Uint8Array, returnedDoc: Pk3Document) => void;
  onClose: () => void;
}

const EV_KEYS: { key: keyof Pk3Document['editable']['evs']; label: string }[] = [
  { key: 'hp', label: 'HP' },
  { key: 'atk', label: '攻擊' },
  { key: 'def', label: '防禦' },
  { key: 'spa', label: '特攻' },
  { key: 'spd', label: '特防' },
  { key: 'spe', label: '速度' },
];

export function WatchSyncModal({
  candidates,
  initialIndex = 0,
  pokemonList,
  onApplyWatchReturn,
  onClose,
}: WatchSyncModalProps) {
  const { displayLanguage } = useLanguage();
  const [activeTab, setActiveTab] = useState<'send' | 'return'>('send');
  const [selectedIdx, setSelectedIdx] = useState(() =>
    Math.min(Math.max(0, initialIndex), Math.max(0, candidates.length - 1)),
  );

  // Send state
  const [detail, setDetail] = useState<DetailedPokemon | null>(null);
  const [copied, setCopied] = useState(false);

  // Return state
  const [returnInput, setReturnInput] = useState('');
  const [appliedSuccess, setAppliedSuccess] = useState(false);

  const pokemonMap = useMemo(() => new Map(pokemonList.map((p) => [p.pid, p])), [pokemonList]);
  const selectedCandidate = candidates[selectedIdx] ?? null;

  const getSpeciesName = (nationalId: number, fallback: string) => {
    const base = pokemonMap.get(nationalId);
    if (!base) return fallback;
    return base.name[displayLanguage] || base.name.zh || base.name.en || fallback;
  };

  // Load detail whenever selected candidate changes
  useEffect(() => {
    if (!selectedCandidate) {
      setDetail(null);
      return;
    }
    let cancelled = false;
    setCopied(false);

    const { nationalId } = selectedCandidate.doc.readOnly;
    fetchPokemonDetail(String(nationalId))
      .then((loadedDetail) => {
        if (!cancelled) setDetail(loadedDetail);
      })
      .catch(() => {
        if (!cancelled) setDetail(null);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedCandidate]);

  const packedPayload = useMemo(() => {
    if (!selectedCandidate) return '';
    const name = getSpeciesName(
      selectedCandidate.doc.readOnly.nationalId,
      selectedCandidate.doc.readOnly.nickname,
    );
    return packDayCarePayload({
      doc: selectedCandidate.doc,
      speciesName: name,
      detail,
      sprite: null,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCandidate, detail, displayLanguage]);

  const handleCopyPayload = async () => {
    if (!packedPayload || !selectedCandidate) return;
    try {
      await navigator.clipboard.writeText(packedPayload);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Clipboard fallback ignored
    }
  };

  // Parse Watch Export (128-char Base64 with growth trailer, or legacy 108-char)
  const parsedReturn = useMemo(() => {
    const trimmed = returnInput.trim();
    if (!trimmed) return { status: 'empty' as const };
    try {
      const { bytes80, doc, trailer } = unpackWatchExport(trimmed);
      const report = computeDayCareReport(trailer, doc);
      return { status: 'ok' as const, bytes80, doc, report };
    } catch (err) {
      return {
        status: 'error' as const,
        message: err instanceof Error ? err.message : '無法解析手錶匯出的 Base64 字串',
      };
    }
  }, [returnInput]);

  const handlePasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setReturnInput(text.trim());
        setAppliedSuccess(false);
      }
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleApplyReturn = () => {
    if (parsedReturn.status !== 'ok') return;
    onApplyWatchReturn(parsedReturn.bytes80, parsedReturn.doc);
    setAppliedSuccess(true);
  };

  return (
    <div
      className='fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 backdrop-blur-xs sm:p-6'
      onClick={onClose}
    >
      <div
        className='flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border-2 border-[#34925e] bg-white shadow-2xl'
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className='flex items-center justify-between border-b border-teal-100 bg-[#dcf1f1] px-4 py-3'>
          <div className='flex items-center gap-2'>
            <Watch className='h-5 w-5 text-[#115e59]' />
            <div>
              <h3 className='text-sm font-bold text-[#115e59] sm:text-base'>
                Garmin Venu 2 Plus · 培育屋同步
              </h3>
              <p className='text-[11px] text-slate-600'>
                打包寄放至手錶（.pk3 + 24×24 像素圖）或貼回 108 字元 Base64 結算成長
              </p>
            </div>
          </div>
          <button
            type='button'
            onClick={onClose}
            className='rounded-lg p-1.5 text-slate-500 hover:bg-white/70 hover:text-slate-800'
            aria-label='關閉'
          >
            <X className='h-4 w-4' />
          </button>
        </div>

        {/* Tabs */}
        <div className='grid grid-cols-2 border-b border-slate-200 bg-slate-50 text-xs font-bold sm:text-sm'>
          <button
            type='button'
            onClick={() => setActiveTab('send')}
            className={`py-2.5 transition-colors ${
              activeTab === 'send'
                ? 'border-b-2 border-[#0d9488] bg-white text-[#115e59]'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            1. 寄放至手錶（產生 Base64）
          </button>
          <button
            type='button'
            onClick={() => setActiveTab('return')}
            className={`py-2.5 transition-colors ${
              activeTab === 'return'
                ? 'border-b-2 border-[#0d9488] bg-white text-[#115e59]'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            2. 從手錶領回（108 字元還原）
          </button>
        </div>

        {/* Body */}
        <div className='flex-1 overflow-y-auto p-4 sm:p-5'>
          {activeTab === 'send' ? (
            candidates.length === 0 ? (
              <div className='rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500'>
                隊伍與電腦箱目前沒有寶可夢，請先領取預設或上傳 `.pk3`。
              </div>
            ) : (
              <div className='space-y-4'>
                {/* Candidate Selector */}
                <div>
                  <label className='mb-1.5 block text-xs font-bold text-slate-700'>
                    選擇要寄放到 Garmin 手錶的寶可夢
                  </label>
                  <select
                    value={selectedIdx}
                    onChange={(e) => setSelectedIdx(Number(e.target.value))}
                    className='w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 focus:border-[#0d9488] focus:outline-none'
                  >
                    {candidates.map((c, idx) => {
                      const name = getSpeciesName(c.doc.readOnly.nationalId, c.doc.readOnly.nickname);
                      return (
                        <option key={`${c.label}-${idx}`} value={idx}>
                          {c.label} · {name} (Lv.{c.doc.readOnly.level})
                        </option>
                      );
                    })}
                  </select>
                </div>

                {/* HD Sprite Preview + Stats */}
                {selectedCandidate && (
                  <div className='flex flex-wrap items-center gap-4 rounded-xl border border-teal-100 bg-slate-950 p-4 text-white'>
                    <div className='flex flex-col items-center gap-1'>
                      <img
                        src={`${import.meta.env.BASE_URL}images/pmIcon/${selectedCandidate.doc.readOnly.nationalId}${selectedCandidate.doc.readOnly.isShiny ? 's' : ''}.png`}
                        alt={selectedCandidate.doc.readOnly.nickname}
                        className='h-24 w-24 rounded-lg border border-slate-800 bg-black object-contain'
                        style={{ imageRendering: 'pixelated' }}
                      />
                      <span className='text-[10px] text-slate-400'>
                        手錶背景自動抓取原圖
                      </span>
                    </div>

                    <div className='min-w-0 flex-1 space-y-1.5 text-xs'>
                      <div className='flex items-center gap-2'>
                        <span className='text-base font-bold text-[#3ee0b0]'>
                          {getSpeciesName(
                            selectedCandidate.doc.readOnly.nationalId,
                            selectedCandidate.doc.readOnly.nickname,
                          )}
                        </span>
                        <span className='rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[11px]'>
                          Lv.{selectedCandidate.doc.readOnly.level}
                        </span>
                        {selectedCandidate.doc.readOnly.isShiny && (
                          <span className='rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300'>
                            ★ 色違
                          </span>
                        )}
                      </div>
                      <div className='text-slate-300'>
                        EXP：{selectedCandidate.doc.readOnly.exp.toLocaleString()} · 親密度：
                        {readFriendshipFromDoc(selectedCandidate.doc)}
                      </div>
                      <div className='flex flex-wrap gap-1.5 pt-1 text-[11px] text-slate-400'>
                        {EV_KEYS.map(({ key, label }) => (
                          <span key={key} className='rounded bg-slate-900 px-1.5 py-0.5'>
                            {label} {selectedCandidate.doc.editable.evs[key]}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* Packed Base64 Output */}
                <div className='space-y-2'>
                  <div className='flex items-center justify-between'>
                    <span className='text-xs font-bold text-slate-700'>
                      Garmin Connect 錶面設定輸入字串（`pk3BundleBase64`）
                    </span>
                    <span className='rounded-full bg-teal-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#115e59]'>
                      {packedPayload.length} 字元
                    </span>
                  </div>
                  <textarea
                    readOnly
                    value={packedPayload}
                    rows={4}
                    onClick={(e) => e.currentTarget.select()}
                    className='w-full rounded-lg border border-slate-300 bg-slate-50 p-2.5 font-mono text-[11px] leading-relaxed text-slate-700 focus:border-[#0d9488] focus:outline-none'
                  />
                  <div className='flex flex-wrap items-center justify-end gap-2'>
                    <span className='text-[11px] text-slate-500'>
                      寄放基準由手錶自動記錄，領回時會顯示成長結算。
                    </span>
                    <button
                      type='button'
                      onClick={handleCopyPayload}
                      disabled={!packedPayload}
                      className='inline-flex items-center gap-1.5 rounded-lg bg-[#0d9488] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#0f766e] disabled:opacity-50'
                    >
                      {copied ? <Check className='h-3.5 w-3.5' /> : <Copy className='h-3.5 w-3.5' />}
                      {copied ? '已複製' : '複製 Base64'}
                    </button>
                  </div>
                </div>
              </div>
            )
          ) : (
            <div className='space-y-4'>
              <div className='space-y-2'>
                <div className='flex items-center justify-between'>
                  <label className='text-xs font-bold text-slate-700'>
                    貼入手錶 QR Code 掃描出的 Base64（128 字元，舊版 108 字元亦可）
                  </label>
                  <button
                    type='button'
                    onClick={handlePasteFromClipboard}
                    className='inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50'
                  >
                    <ClipboardPaste className='h-3 w-3' />
                    從剪貼簿貼上
                  </button>
                </div>
                <textarea
                  value={returnInput}
                  onChange={(e) => {
                    setReturnInput(e.target.value);
                    setAppliedSuccess(false);
                  }}
                  rows={3}
                  placeholder='貼上手錶 QR Code 掃描出的 Base64 字串...'
                  className='w-full rounded-lg border border-slate-300 bg-white p-2.5 font-mono text-xs text-slate-800 focus:border-[#0d9488] focus:outline-none'
                />
              </div>

              {parsedReturn.status === 'error' && (
                <div className='rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700'>
                  {parsedReturn.message}
                </div>
              )}

              {parsedReturn.status === 'ok' && (
                <div className='space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4'>
                  <div className='flex items-center justify-between'>
                    <div className='flex items-center gap-1.5 text-sm font-bold text-emerald-900'>
                      <Sparkles className='h-4 w-4 text-emerald-600' />
                      培育屋成長結算報告
                    </div>
                    <span className='text-xs font-semibold text-emerald-700'>
                      {getSpeciesName(
                        parsedReturn.doc.readOnly.nationalId,
                        parsedReturn.doc.readOnly.nickname,
                      )}
                      {parsedReturn.report.hasReport
                        ? '（手錶結算報告）'
                        : '（舊版匯出，無結算資料，顯示目前數值）'}
                    </span>
                  </div>

                  {parsedReturn.report.hasReport && (
                    <div className='flex flex-wrap gap-2 text-[11px] font-semibold text-emerald-800'>
                      <span className='rounded-full bg-white px-2.5 py-1 ring-1 ring-emerald-200'>
                        培育 {parsedReturn.report.days} 天
                      </span>
                      <span className='rounded-full bg-white px-2.5 py-1 ring-1 ring-emerald-200'>
                        拾荒吃了 {parsedReturn.report.pickups} 個道具
                      </span>
                    </div>
                  )}

                  <div className='grid grid-cols-3 gap-2 text-xs'>
                    <div className='rounded-lg border border-emerald-200 bg-white p-2.5'>
                      <div className='text-[11px] text-slate-500'>等級</div>
                      <div className='mt-0.5 font-bold text-slate-800'>
                        Lv.{parsedReturn.report.beforeLevel} → Lv.{parsedReturn.report.afterLevel}
                      </div>
                      {parsedReturn.report.levelDelta > 0 && (
                        <div className='text-[11px] font-bold text-emerald-600'>
                          +{parsedReturn.report.levelDelta} Lv
                        </div>
                      )}
                    </div>

                    <div className='rounded-lg border border-emerald-200 bg-white p-2.5'>
                      <div className='text-[11px] text-slate-500'>經驗值 (EXP)</div>
                      <div className='mt-0.5 font-bold text-slate-800'>
                        {parsedReturn.report.afterExp.toLocaleString()}
                      </div>
                      {parsedReturn.report.expDelta > 0 && (
                        <div className='text-[11px] font-bold text-emerald-600'>
                          +{parsedReturn.report.expDelta.toLocaleString()}
                        </div>
                      )}
                    </div>

                    <div className='rounded-lg border border-emerald-200 bg-white p-2.5'>
                      <div className='text-[11px] text-slate-500'>親密度</div>
                      <div className='mt-0.5 font-bold text-slate-800'>
                        {parsedReturn.report.beforeFriendship} → {parsedReturn.report.afterFriendship}
                      </div>
                      {parsedReturn.report.friendshipDelta !== 0 && (
                        <div className='text-[11px] font-bold text-emerald-600'>
                          {parsedReturn.report.friendshipDelta > 0 ? '+' : ''}
                          {parsedReturn.report.friendshipDelta}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className='grid grid-cols-3 gap-1.5 sm:grid-cols-6'>
                    {EV_KEYS.map(({ key, label }) => {
                      const val = parsedReturn.report.afterEvs[key];
                      const delta = parsedReturn.report.evDeltas[key];
                      return (
                        <div
                          key={key}
                          className='rounded-lg border border-emerald-200 bg-white px-2 py-1.5 text-center text-xs'
                        >
                          <div className='text-[10px] font-semibold text-slate-500'>{label}</div>
                          <div className='font-bold text-slate-800'>{val}</div>
                          {delta > 0 && (
                            <div className='text-[10px] font-bold text-emerald-600'>+{delta}</div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className='flex items-center justify-end gap-2 pt-1'>
                    <button
                      type='button'
                      onClick={handleApplyReturn}
                      className='inline-flex items-center gap-1.5 rounded-lg bg-[#0d9488] px-4 py-2 text-xs font-bold text-white hover:bg-[#0f766e]'
                    >
                      {appliedSuccess ? <Check className='h-3.5 w-3.5' /> : <Watch className='h-3.5 w-3.5' />}
                      {appliedSuccess ? '已領回並更新至隊伍／電腦箱' : '領回並寫入隊伍／電腦箱'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
