import { useLanguage } from '@/contexts/LanguageContext';
import { FromClass, ToClass } from '@/lib/color';
import { cn } from '@/lib/utils';
import type { Move } from '@/types/move';
import type { Pk3Document, Pk3EditableData, Pk3ValidationResult } from '@/types/pk3';
import type { DetailedPokemon, Pokemon } from '@/types/pokemon';
import {
  AlertTriangle,
  Backpack,
  BarChart3,
  CheckCircle2,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Swords,
  UserCheck,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { EvEditor } from './EvEditor';
import { GenderSymbol } from './GenderSymbol';
import { HeldItemEditor } from './HeldItemEditor';
import { MoveEditor } from './MoveEditor';
import { Pk3SummaryCard } from './Pk3SummaryCard';

interface Pk3EditorModalProps {
  doc: Pk3Document;
  edited: Pk3EditableData;
  pokemonBase: Pokemon | undefined;
  pokemonDetail: DetailedPokemon | null;
  detailLoading: boolean;
  moveList: Move[];
  validation: Pk3ValidationResult | null;
  canReset: boolean;
  onChange: (next: Pk3EditableData) => void;
  onResetEdits: () => void;
  onClose: () => void;
}

type EditorTab = 'summary' | 'evs' | 'moves' | 'item';

const GEN3_LANGUAGES: Record<number, { code: string; label: string }> = {
  1: { code: 'JPN', label: '日文' },
  2: { code: 'ENG', label: '英文' },
  3: { code: 'FRE', label: '法文' },
  4: { code: 'ITA', label: '義文' },
  5: { code: 'GER', label: '德文' },
  7: { code: 'SPA', label: '西文' },
};

const TABS: { id: EditorTab; label: string; icon: typeof UserCheck }[] = [
  { id: 'summary', label: '能力資訊', icon: UserCheck },
  { id: 'evs', label: '努力值', icon: BarChart3 },
  { id: 'moves', label: '招式', icon: Swords },
  { id: 'item', label: '道具', icon: Backpack },
];

export function Pk3EditorModal({
  doc,
  edited,
  pokemonBase,
  pokemonDetail,
  detailLoading,
  moveList,
  validation,
  canReset,
  onChange,
  onResetEdits,
  onClose,
}: Pk3EditorModalProps) {
  const { displayLanguage } = useLanguage();
  const [activeTab, setActiveTab] = useState<EditorTab>('summary');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  const { readOnly } = doc;
  const langInfo = GEN3_LANGUAGES[readOnly.language] ?? {
    code: `#${readOnly.language}`,
    label: `語言 #${readOnly.language}`,
  };
  const displayName = pokemonDetail?.name ??
    pokemonBase?.name ?? {
      zh: `#${readOnly.nationalId}`,
      en: `Pokemon #${readOnly.nationalId}`,
      ja: `#${readOnly.nationalId}`,
    };
  const types = pokemonDetail?.types ?? pokemonBase?.types ?? ['Normal'];
  const primaryType = types[0] || 'Normal';
  const secondaryType = types[1] || primaryType;

  const spritePath = readOnly.isShiny
    ? `${import.meta.env.BASE_URL}images/pmIcon/${readOnly.nationalId}s.png`
    : `${import.meta.env.BASE_URL}images/pmIcon/${readOnly.nationalId}.png`;

  const hasErrors = Boolean(validation && validation.errors.length > 0);

  return (
    <div
      className='fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-2.5 backdrop-blur-[2px] sm:p-4'
      onClick={onClose}
      role='dialog'
      aria-modal='true'
      aria-label={`${displayName.zh} 微調器`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className='flex h-[595px] max-h-[88dvh] w-full flex-col overflow-hidden rounded-2xl border-2 border-[#34925e] bg-white shadow-2xl sm:h-[585px] sm:max-h-[88dvh] sm:max-w-3xl'
      >
        {/* Top Type-Gradient Header */}
        <div
          className={cn(
            'flex shrink-0 items-center justify-between gap-2 border-b border-[#34925e]/25 bg-linear-to-r px-3.5 py-2.5 sm:px-5',
            FromClass[primaryType as keyof typeof FromClass] || 'from-teal-100',
            ToClass[secondaryType as keyof typeof ToClass] || 'to-emerald-100',
          )}
        >
          <div className='flex min-w-0 items-center gap-2'>
            <img
              src={spritePath}
              alt={displayName.zh}
              className='h-9 w-9 shrink-0 object-contain drop-shadow-xs'
              style={{ imageRendering: 'pixelated' }}
            />
            <div className='min-w-0'>
              <div className='flex flex-wrap items-center gap-1.5'>
                <h2 className='truncate text-base font-bold text-slate-900'>{displayName.zh}</h2>
                <span className='text-xs font-medium text-slate-700/85'>
                  ({displayName[displayLanguage]})
                </span>
                <span className='inline-flex items-center gap-0.5 font-mono text-xs font-extrabold text-[#0f766e]'>
                  <GenderSymbol gender={readOnly.gender} className='text-sm' />
                  Lv.{readOnly.level}
                </span>
                <span
                  title={`國籍／語言：${langInfo.label} (${langInfo.code})`}
                  className='inline-flex h-4.5 items-center rounded bg-white/85 px-1.5 font-mono text-[10px] font-bold text-slate-700 ring-1 ring-black/5'
                >
                  {langInfo.code}
                </span>
                {readOnly.isShiny && (
                  <span className='inline-flex h-4.5 items-center gap-0.5 rounded bg-amber-300/95 px-1.5 text-[10px] font-bold text-amber-950 ring-1 ring-amber-500/20'>
                    <Sparkles className='h-2.5 w-2.5' /> ★
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className='flex shrink-0 items-center gap-1.5'>
            <span
              className={cn(
                'inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold shadow-xs',
                hasErrors
                  ? 'border-red-300 bg-red-50 text-red-700'
                  : 'border-emerald-300/80 bg-emerald-50/95 text-emerald-700',
              )}
            >
              {hasErrors ? (
                <AlertTriangle className='h-3.5 w-3.5' />
              ) : (
                <ShieldCheck className='h-3.5 w-3.5' />
              )}
              {hasErrors ? '有誤' : '合法'}
            </span>

            <button
              type='button'
              disabled={!canReset}
              onClick={onResetEdits}
              title='還原為開啟時的數值'
              className='inline-flex items-center gap-1 rounded-lg border border-slate-300/80 bg-white/90 px-2 py-1 text-xs font-semibold text-slate-700 shadow-xs transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-40'
            >
              <RotateCcw className='h-3 w-3' />
              <span className='hidden sm:inline'>還原</span>
            </button>

            <button
              type='button'
              onClick={onClose}
              aria-label='關閉微調器'
              className='inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-300/80 bg-white/90 text-slate-600 shadow-xs transition-colors hover:bg-white hover:text-slate-900'
            >
              <X className='h-4 w-4' />
            </button>
          </div>
        </div>

        {/* 4-Tab Bar */}
        <div className='grid shrink-0 grid-cols-4 gap-1 border-b border-teal-100 bg-white px-3 py-2 sm:px-5'>
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type='button'
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition-all sm:text-sm',
                  isActive
                    ? 'bg-[#0d9488] text-white shadow-xs'
                    : 'text-slate-600 hover:bg-teal-50 hover:text-[#115e59]',
                )}
              >
                <Icon className='h-3.5 w-3.5 shrink-0' />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Tab Content */}
        <div className='flex-1 overflow-y-auto p-4 sm:p-5'>
          {activeTab === 'summary' && (
            <Pk3SummaryCard
              doc={doc}
              pokemonBase={pokemonBase}
              pokemonDetail={pokemonDetail}
              embedded
            />
          )}

          {activeTab === 'evs' && (
            <EvEditor
              evs={edited.evs}
              onChange={(evs) => onChange({ ...edited, evs })}
              embedded
            />
          )}

          {activeTab === 'moves' &&
            (detailLoading ? (
              <div className='py-10 text-center text-sm text-slate-500'>
                正在載入該寶可夢的第三世代升級招式資料...
              </div>
            ) : (
              <MoveEditor
                moves={edited.moves}
                originalMoves={doc.editable.moves}
                currentLevel={doc.readOnly.level}
                pokemonDetail={pokemonDetail}
                moveList={moveList}
                onChange={(moves) => onChange({ ...edited, moves })}
                embedded
              />
            ))}

          {activeTab === 'item' && (
            <HeldItemEditor
              heldItemId={edited.heldItemId}
              originalHeldItemId={doc.editable.heldItemId}
              onChange={(heldItemId) => onChange({ ...edited, heldItemId })}
              embedded
            />
          )}
        </div>

        {/* Sticky Footer */}
        <div className='shrink-0 border-t border-teal-100 bg-white px-4 py-3 sm:px-5'>
          {validation && validation.errors.length > 0 ? (
            <div className='flex items-start justify-between gap-3'>
              <div className='space-y-0.5 text-xs text-red-700'>
                <p className='flex items-center gap-1.5 font-bold'>
                  <AlertTriangle className='h-3.5 w-3.5 shrink-0' />
                  尚未通過合法性檢查（修正後才會同步回隊伍）：
                </p>
                <p className='pl-5'>{validation.errors[0]}</p>
              </div>
              <button
                type='button'
                onClick={onClose}
                className='shrink-0 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50'
              >
                關閉
              </button>
            </div>
          ) : (
            <div className='flex items-center justify-between gap-3'>
              <div className='flex items-center gap-1.5 text-xs text-emerald-700'>
                <CheckCircle2 className='h-4 w-4 shrink-0 text-emerald-600' />
                <span>
                  {validation?.warnings.length
                    ? validation.warnings[0]
                    : '修改已即時驗證並同步至隊伍'}
                </span>
              </div>
              <button
                type='button'
                onClick={onClose}
                className='shrink-0 rounded-xl bg-[#0d9488] px-5 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#115e59]'
              >
                完成
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
