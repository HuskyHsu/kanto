import { getEvTotal, MAX_EV_PER_STAT, MAX_EV_TOTAL } from '@/lib/pk3/legality';
import type { Pk3Evs } from '@/types/pk3';
import { RotateCcw } from 'lucide-react';

interface EvEditorProps {
  evs: Pk3Evs;
  onChange: (next: Pk3Evs) => void;
}

const EV_FIELDS: { key: keyof Pk3Evs; label: string; short: string; color: string }[] = [
  { key: 'hp', label: 'HP', short: 'HP', color: 'accent-emerald-600' },
  { key: 'atk', label: '攻擊', short: 'ATK', color: 'accent-rose-600' },
  { key: 'def', label: '防禦', short: 'DEF', color: 'accent-amber-600' },
  { key: 'spa', label: '特攻', short: 'SPA', color: 'accent-sky-600' },
  { key: 'spd', label: '特防', short: 'SPD', color: 'accent-indigo-600' },
  { key: 'spe', label: '速度', short: 'SPE', color: 'accent-teal-600' },
];

export function EvEditor({ evs, onChange }: EvEditorProps) {
  const total = getEvTotal(evs);
  const remaining = MAX_EV_TOTAL - total;
  const isOverLimit = total > MAX_EV_TOTAL;

  const updateStat = (key: keyof Pk3Evs, rawValue: number) => {
    const clamped = Math.max(0, Math.min(MAX_EV_PER_STAT, Math.floor(Number.isNaN(rawValue) ? 0 : rawValue)));
    onChange({ ...evs, [key]: clamped });
  };

  const resetAll = () => {
    onChange({ hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 });
  };

  const fillMax = (key: keyof Pk3Evs) => {
    const otherSum = total - evs[key];
    const maxAllowed = Math.max(0, Math.min(MAX_EV_PER_STAT, MAX_EV_TOTAL - otherSum));
    onChange({ ...evs, [key]: maxAllowed });
  };

  return (
    <div className='rounded-2xl border border-teal-200/80 bg-white/90 p-4 shadow-sm sm:p-5'>
      <div className='flex items-start justify-between gap-3'>
        <div>
          <h3 className='text-base font-bold text-[#115e59]'>努力值調整（EVs）</h3>
          <p className='text-xs text-slate-500'>
            單項上限 {MAX_EV_PER_STAT}，總和上限 {MAX_EV_TOTAL}
          </p>
        </div>

        <button
          type='button'
          onClick={resetAll}
          className='inline-flex shrink-0 items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 sm:px-3'
        >
          <RotateCcw className='h-3.5 w-3.5' />
          全部歸零
        </button>
      </div>

      {/* Total progress bar */}
      <div className='mt-3 rounded-xl border border-slate-200/80 bg-slate-50 p-2.5 sm:mt-4 sm:p-3'>
        <div className='flex items-center justify-between text-xs font-semibold'>
          <span className={isOverLimit ? 'text-red-600' : 'text-slate-700'}>
            總努力值：{total} / {MAX_EV_TOTAL}
          </span>
          <span className={remaining < 0 ? 'text-red-600' : 'text-[#0d9488]'}>
            {remaining >= 0 ? `剩餘：${remaining}` : `超出 ${Math.abs(remaining)}`}
          </span>
        </div>
        <div className='mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-200 sm:mt-2 sm:h-2.5'>
          <div
            className={`h-full transition-all ${isOverLimit ? 'bg-red-500' : 'bg-[#0d9488]'}`}
            style={{ width: `${Math.min(100, (total / MAX_EV_TOTAL) * 100)}%` }}
          />
        </div>
      </div>

      {/* 6 Stat rows: 2-row compact on mobile, 1-row on sm+ */}
      <div className='mt-4 space-y-3.5 sm:space-y-3'>
        {EV_FIELDS.map(({ key, label, color }) => (
          <div key={key} className='flex flex-col gap-1.5 sm:grid sm:grid-cols-12 sm:items-center sm:gap-2'>
            <div className='flex items-center justify-between sm:col-span-3'>
              <label className='text-xs font-bold text-slate-700'>{label}</label>
              <div className='flex items-center gap-1.5 sm:hidden'>
                <input
                  type='number'
                  min={0}
                  max={MAX_EV_PER_STAT}
                  value={evs[key]}
                  onChange={(e) => updateStat(key, Number(e.target.value))}
                  className='w-14 rounded-lg border border-slate-300 px-2 py-1 text-right font-mono text-xs font-bold text-slate-800 focus:border-[#0d9488] focus:outline-none'
                />
                <button
                  type='button'
                  onClick={() => updateStat(key, 0)}
                  className='rounded-md border border-slate-200 px-2 py-1 text-[11px] text-slate-600 hover:bg-slate-100'
                >
                  0
                </button>
                <button
                  type='button'
                  onClick={() => fillMax(key)}
                  className='rounded-md border border-teal-200 bg-teal-50 px-2 py-1 text-[11px] font-medium text-[#115e59] hover:bg-teal-100'
                >
                  Max
                </button>
              </div>
            </div>

            <div className='flex items-center sm:col-span-6'>
              <input
                type='range'
                min={0}
                max={MAX_EV_PER_STAT}
                value={evs[key]}
                onChange={(e) => updateStat(key, Number(e.target.value))}
                className={`h-2 w-full cursor-pointer appearance-none rounded-full bg-slate-200 ${color}`}
              />
            </div>

            <div className='hidden items-center justify-end gap-1.5 sm:col-span-3 sm:flex'>
              <input
                type='number'
                min={0}
                max={MAX_EV_PER_STAT}
                value={evs[key]}
                onChange={(e) => updateStat(key, Number(e.target.value))}
                className='w-16 rounded-lg border border-slate-300 px-2 py-1 text-right font-mono text-xs font-bold text-slate-800 focus:border-[#0d9488] focus:outline-none'
              />
              <button
                type='button'
                onClick={() => updateStat(key, 0)}
                className='rounded-md border border-slate-200 px-2 py-1 text-[11px] text-slate-600 hover:bg-slate-100'
                title='歸零'
              >
                0
              </button>
              <button
                type='button'
                onClick={() => fillMax(key)}
                className='rounded-md border border-teal-200 bg-teal-50 px-2 py-1 text-[11px] font-medium text-[#115e59] hover:bg-teal-100'
                title='補滿可用最大值'
              >
                Max
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
