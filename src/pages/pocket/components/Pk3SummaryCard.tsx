import { useLanguage } from '@/contexts/LanguageContext';
import { getGen3BallName, getGen3GameName, getGen3LocationName } from '@/data/gen3/origins';
import { BgClass, FromClass, ToClass } from '@/lib/color';
import { GEN3_NATURES } from '@/lib/pk3/natures';
import { cn } from '@/lib/utils';
import type { Pk3Document } from '@/types/pk3';
import type { DetailedPokemon, Pokemon } from '@/types/pokemon';
import { Lock, RotateCcw, ShieldCheck, Sparkles } from 'lucide-react';
import { GenderSymbol } from './GenderSymbol';

interface Pk3SummaryCardProps {
  doc: Pk3Document;
  pokemonBase: Pokemon | undefined;
  pokemonDetail: DetailedPokemon | null;
  canReset?: boolean;
  onResetEdits?: () => void;
  onResetFile?: () => void;
  embedded?: boolean;
}

const STAT_SHORT_ZH: Record<string, string> = {
  atk: '攻',
  def: '防',
  spe: '速',
  spa: '特攻',
  spd: '特防',
};

const GEN3_LANGUAGES: Record<number, { code: string; label: string }> = {
  1: { code: 'JPN', label: '日文' },
  2: { code: 'ENG', label: '英文' },
  3: { code: 'FRE', label: '法文' },
  4: { code: 'ITA', label: '義文' },
  5: { code: 'GER', label: '德文' },
  7: { code: 'SPA', label: '西文' },
};

export function Pk3SummaryCard({
  doc,
  pokemonBase,
  pokemonDetail,
  canReset = false,
  onResetEdits,
  onResetFile,
  embedded = false,
}: Pk3SummaryCardProps) {
  const { displayLanguage } = useLanguage();
  const { readOnly } = doc;
  const nature = GEN3_NATURES[readOnly.natureIndex];
  const langInfo = GEN3_LANGUAGES[readOnly.language] ?? {
    code: `#${readOnly.language}`,
    label: `語言 #${readOnly.language}`,
  };
  const displayName = pokemonDetail?.name ?? pokemonBase?.name ?? {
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

  const ivEntries = [
    { label: 'HP', value: readOnly.ivs.hp },
    { label: 'ATK', value: readOnly.ivs.atk },
    { label: 'DEF', value: readOnly.ivs.def },
    { label: 'SPA', value: readOnly.ivs.spa },
    { label: 'SPD', value: readOnly.ivs.spd },
    { label: 'SPE', value: readOnly.ivs.spe },
  ];

  const getIvBarColor = (val: number) => {
    if (val === 31) return 'bg-amber-500';
    if (val >= 25) return 'bg-emerald-500';
    if (val >= 15) return 'bg-[#0d9488]';
    return 'bg-slate-400';
  };

  const natureModifier =
    nature?.up && nature?.down
      ? `+${STAT_SHORT_ZH[nature.up]} -${STAT_SHORT_ZH[nature.down]}`
      : '無補正';

  const bodyContent = (
    <div className={cn('space-y-3', embedded ? '' : 'p-3.5 sm:p-5')}>
        <div className='flex flex-col gap-3 md:flex-row md:items-stretch md:gap-3.5'>
          {/* Left: Sprite + Trainer Memo (stretches to match right IV box height on md+) */}
          <div className='flex min-w-0 flex-1 items-stretch gap-3'>
            {/* Framed Sprite Window */}
            <div className='relative flex min-h-28 w-28 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50/80 sm:min-h-32 sm:w-34'>
              <span className='absolute top-1.5 left-2 font-mono text-[11px] font-bold text-slate-400'>
                #{String(readOnly.nationalId).padStart(3, '0')}
              </span>
              <span className='absolute top-1.5 right-2 inline-flex items-center font-mono text-xs font-extrabold text-[#0f766e]'>
                <GenderSymbol gender={readOnly.gender} className='mr-0.5 text-[13px]' />
                Lv.{readOnly.level}
              </span>
              <div
                className='h-24 w-24 -scale-x-100 bg-contain bg-center bg-no-repeat sm:h-28 sm:w-28'
                style={{
                  backgroundImage: `url(${spritePath})`,
                  imageRendering: 'pixelated',
                }}
                role='img'
                aria-label={displayName.zh}
              />
              <div className='absolute bottom-1.5 right-1.5 flex gap-1'>
                {types.map((t) => (
                  <span
                    key={t}
                    className={cn(
                      'rounded px-2 py-0.5 text-[10px] font-bold uppercase text-white shadow-xs',
                      BgClass[t as keyof typeof BgClass] || 'bg-slate-400',
                    )}
                  >
                    {t}
                  </span>
                ))}
              </div>
            </div>

            {/* Trainer Memo Info Grid */}
            <div className='grid min-w-0 flex-1 grid-cols-2 gap-2 md:content-stretch'>
              <div className='flex flex-col justify-center rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-2'>
                <div className='whitespace-nowrap text-[11px] font-medium text-slate-400'>初訓家</div>
                <div className='mt-0.5 flex items-center gap-1 truncate text-sm font-bold text-slate-800 sm:text-base'>
                  <span className='truncate'>{readOnly.otName}</span>
                  <GenderSymbol gender={readOnly.otGender} className='shrink-0 text-xs' />
                </div>
              </div>

              <div className='flex flex-col justify-center rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-2'>
                <div className='whitespace-nowrap text-[11px] font-medium text-slate-400'>親密度</div>
                <div className='mt-0.5 font-mono text-sm font-bold text-slate-800 sm:text-base'>
                  {readOnly.friendship}
                </div>
              </div>

              <div className='col-span-2 flex flex-col justify-center rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-2'>
                <div className='whitespace-nowrap text-[11px] font-medium text-slate-400'>性格</div>
                <div className='mt-0.5 flex flex-wrap items-baseline gap-1.5'>
                  <span className='text-sm font-bold text-slate-800 sm:text-base'>
                    {nature ? `${nature.zh} (${nature[displayLanguage]})` : `#${readOnly.natureIndex}`}
                  </span>
                  <span className='text-xs font-semibold text-[#0d9488] sm:text-sm'>
                    {natureModifier}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Horizontal IV Bars */}
          <div className='flex flex-col justify-center rounded-xl border border-slate-200 bg-slate-50/80 p-3 md:w-[256px] md:shrink-0'>
            <div className='mb-2 flex items-center text-xs font-semibold text-slate-600'>
              <span className='inline-flex items-center gap-1'>
                <Lock className='h-3.5 w-3.5 text-slate-400' />
                個體值（IVs）
              </span>
            </div>

            <div className='grid grid-cols-2 gap-x-3 gap-y-2 md:grid-cols-1 md:gap-y-1.5'>
              {ivEntries.map((iv) => (
                <div key={iv.label} className='flex items-center gap-2'>
                  <span className='font-press-start w-9 shrink-0 text-[9px] text-slate-500'>
                    {iv.label}
                  </span>
                  <div className='h-2.5 flex-1 overflow-hidden rounded-full bg-slate-200'>
                    <div
                      className={cn('h-full rounded-full transition-all', getIvBarColor(iv.value))}
                      style={{ width: `${Math.max(4, (iv.value / 31) * 100)}%` }}
                    />
                  </div>
                  <span
                    className={cn(
                      'w-6 shrink-0 text-right font-mono text-xs font-bold sm:text-sm',
                      iv.value === 31 ? 'text-amber-600' : 'text-slate-700',
                    )}
                  >
                    {iv.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Bottom: Advanced read-only details (always expanded inside modal) */}
        {embedded ? (
          <div className='rounded-xl border border-slate-200 bg-slate-50/75 p-3'>
            <div className='mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-600'>
              <Lock className='h-3.5 w-3.5 text-slate-400' />
              <span>進階唯讀參數</span>
            </div>
            <div className='grid grid-cols-2 gap-x-4 gap-y-1.5 font-mono text-xs text-slate-600 sm:grid-cols-3'>
              <div>
                <span className='text-slate-400'>暱稱 </span>
                <span className='font-semibold text-slate-700'>{readOnly.nickname}</span>
              </div>
              <div>
                <span className='text-slate-400'>TID </span>
                <span className='font-semibold text-slate-700'>
                  {String(readOnly.tid).padStart(5, '0')}
                </span>
              </div>
              <div>
                <span className='text-slate-400'>PID </span>
                <span className='font-semibold text-slate-700'>
                  0x{readOnly.pid.toString(16).toUpperCase().padStart(8, '0')}
                </span>
              </div>
              <div>
                <span className='text-slate-400'>EXP </span>
                <span className='font-semibold text-slate-700'>{readOnly.exp.toLocaleString()}</span>
              </div>
              <div>
                <span className='text-slate-400'>遇見地點 </span>
                <span className='font-sans font-semibold text-slate-700'>
                  {getGen3LocationName(readOnly.metLocation)}
                </span>
              </div>
              <div>
                <span className='text-slate-400'>遇見等級 </span>
                <span className='font-semibold text-slate-700'>
                  {readOnly.metLevel === 0 ? '孵蛋' : `Lv.${readOnly.metLevel}`}
                </span>
              </div>
              <div>
                <span className='text-slate-400'>出身遊戲 </span>
                <span className='font-sans font-semibold text-slate-700'>
                  {getGen3GameName(readOnly.gameOfOrigin)}
                </span>
              </div>
              <div>
                <span className='text-slate-400'>捕獲球種 </span>
                <span className='font-sans font-semibold text-slate-700'>
                  {getGen3BallName(readOnly.ballId)}
                </span>
              </div>
              <div>
                <span className='text-slate-400'>Checksum </span>
                <span className='font-semibold text-slate-700'>
                  0x{readOnly.checksum.toString(16).toUpperCase().padStart(4, '0')}
                </span>
              </div>
            </div>
          </div>
        ) : (
          <details className='rounded-lg border border-slate-200/70 bg-slate-50/60 px-3 py-2 text-[11px] text-slate-500'>
            <summary className='cursor-pointer select-none font-medium text-slate-500 hover:text-slate-700'>
              進階唯讀參數
            </summary>
            <div className='mt-1.5 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-slate-500'>
              <span>暱稱: {readOnly.nickname}</span>
              <span>TID: {String(readOnly.tid).padStart(5, '0')}</span>
              <span>PID: 0x{readOnly.pid.toString(16).toUpperCase().padStart(8, '0')}</span>
              <span>EXP: {readOnly.exp.toLocaleString()}</span>
              <span>
                遇見地點: {getGen3LocationName(readOnly.metLocation)} (
                {readOnly.metLevel === 0 ? '孵蛋' : `Lv.${readOnly.metLevel}`})
              </span>
              <span>出身: {getGen3GameName(readOnly.gameOfOrigin)}</span>
              <span>球種: {getGen3BallName(readOnly.ballId)}</span>
              <span>Checksum: 0x{readOnly.checksum.toString(16).toUpperCase().padStart(4, '0')}</span>
            </div>
          </details>
        )}
      </div>
  );

  if (embedded) return bodyContent;

  return (
    <div className='overflow-hidden rounded-2xl border-2 border-[#34925e] bg-white shadow-[3px_3px_0_0_rgba(52,146,94,0.22)]'>
      {/* GBA Top Title Banner */}
      <div
        className={cn(
          'flex items-center justify-between gap-2 border-b-2 border-[#34925e]/25 bg-linear-to-r px-3.5 py-2.5 sm:px-5',
          FromClass[primaryType as keyof typeof FromClass] || 'from-teal-100',
          ToClass[secondaryType as keyof typeof ToClass] || 'to-emerald-100',
        )}
      >
        <div className='flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2'>
          <h2 className='text-base font-bold text-slate-900 sm:text-lg'>{displayName.zh}</h2>
          <span className='text-xs font-medium text-slate-700/85'>
            ({displayName[displayLanguage]})
          </span>
          <span
            title={`國籍／語言：${langInfo.label} (${langInfo.code})`}
            className='inline-flex h-5 items-center rounded bg-white/85 px-1.5 pt-px font-mono text-[11px] font-bold leading-none text-slate-700 shadow-2xs ring-1 ring-black/5'
          >
            {langInfo.code}
          </span>
          {readOnly.isShiny && (
            <span className='inline-flex h-5 items-center gap-0.5 rounded bg-amber-300/95 px-1.5 pt-px text-[11px] font-bold leading-none text-amber-950 shadow-2xs ring-1 ring-amber-500/20'>
              <Sparkles className='h-3 w-3' /> ★
            </span>
          )}
        </div>

        <div className='flex shrink-0 items-center gap-1.5'>
          <span className='inline-flex items-center gap-1 rounded-lg border border-emerald-300/80 bg-emerald-50/95 px-2 py-1 text-[11px] font-bold text-emerald-700 shadow-xs'>
            <ShieldCheck className='h-3.5 w-3.5' />
            合法
          </span>
          {onResetEdits && (
            <button
              type='button'
              disabled={!canReset}
              onClick={onResetEdits}
              title='還原為讀取時的數值'
              className='inline-flex items-center gap-1 rounded-lg border border-slate-300/80 bg-white/90 px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-xs transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-40'
            >
              <RotateCcw className='h-3 w-3' />
              <span>還原</span>
            </button>
          )}
          {onResetFile && (
            <button
              type='button'
              onClick={onResetFile}
              className='inline-flex items-center gap-1 rounded-lg border border-slate-300/80 bg-white/90 px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-xs transition-colors hover:bg-white'
            >
              <RotateCcw className='h-3 w-3' />
              <span>更換</span>
            </button>
          )}
        </div>
      </div>

      {bodyContent}
    </div>
  );
}
