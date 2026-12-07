import { PokemonTypes } from '@/components/pokemon';
import { useLanguage } from '@/contexts/LanguageContext';
import { WEAKNESS_MULTIPLIERS } from '@/lib/constants/typeEffectiveness';
import { cn } from '@/lib/utils';
import { calculateTypeWeaknesses, filterTypesByEffectiveness } from '@/lib/utils/typeWeakness';
import type { TypeRateProps, TypeWeaknessProps, WeaknessDisplayProps } from '@/types/pokemon';

const EFFECTIVENESS_TERMS = {
  super: {
    zh: '效果絕佳',
    ja: 'こうかばつぐん',
    en: 'Super Effective',
  },
  notVery: {
    zh: '效果不好',
    ja: 'いまひとつ',
    en: 'Not Very Effective',
  },
  none: {
    zh: '沒有效果',
    ja: 'こうかなし',
    en: 'No Effect',
  },
};

function TypeRate({ targetRate, types }: TypeRateProps) {
  const { displayLanguage } = useLanguage();
  const typeWeaknesses = calculateTypeWeaknesses(types);
  const matchingTypes = filterTypesByEffectiveness(typeWeaknesses, targetRate);

  if (matchingTypes.length === 0) {
    return null;
  }

  const badgeColor =
    targetRate >= 2
      ? 'bg-red-500 text-white'
      : targetRate === 0
        ? 'bg-slate-700 text-white'
        : 'bg-emerald-600 text-white';

  const term =
    targetRate >= 2
      ? EFFECTIVENESS_TERMS.super
      : targetRate === 0
        ? EFFECTIVENESS_TERMS.none
        : EFFECTIVENESS_TERMS.notVery;

  const isJa = displayLanguage === 'ja';
  const primaryText = isJa ? term.ja : term.en;

  return (
    <div className='flex flex-col gap-1.5 p-2 sm:px-3 sm:py-2.5 rounded-xl bg-white ring-1 ring-[#15181D]/8 shadow-2xs sm:flex-1 sm:min-w-fit'>
      <div className='flex items-center gap-1.5 whitespace-nowrap'>
        <span
          className={`inline-flex items-center justify-center px-2 py-0.5 rounded-full text-[11px] sm:text-xs font-sans font-extrabold ${badgeColor}`}
        >
          {targetRate}x
        </span>
        <span
          className={cn(
            'hidden sm:inline text-[11px] text-slate-600 font-semibold',
            isJa && 'font-pixel-jp text-[10px] tracking-wide',
          )}
        >
          {primaryText}
        </span>
      </div>
      <div className='flex flex-wrap gap-1 pt-0.5'>
        {matchingTypes.map(({ type }) => (
          <PokemonTypes types={[type]} key={type} />
        ))}
      </div>
    </div>
  );
}

function Weakness({ types }: WeaknessDisplayProps) {
  return (
    <div className='flex flex-wrap gap-2 sm:gap-2.5 items-stretch justify-center sm:justify-start'>
      {WEAKNESS_MULTIPLIERS.map((rate) => (
        <TypeRate targetRate={rate} types={types} key={rate} />
      ))}
    </div>
  );
}

export function TypeWeakness({ pokemon }: TypeWeaknessProps) {
  const { displayLanguage } = useLanguage();
  const isJa = displayLanguage === 'ja';

  return (
    <div className='space-y-2.5'>
      <div className='flex items-center justify-center sm:justify-start gap-2'>
        <span className='text-xs font-sans font-extrabold uppercase text-slate-600'>
          Type Effectiveness
        </span>
        {isJa && (
          <span className='text-xs text-slate-400 font-pixel-jp'>(タイプ相性)</span>
        )}
      </div>
      <Weakness types={pokemon.types} />
    </div>
  );
}
