import { getGenderSymbol } from '@/lib/pk3/gender';
import { cn } from '@/lib/utils';

interface GenderSymbolProps {
  gender: number;
  className?: string;
}

export function GenderSymbol({ gender, className }: GenderSymbolProps) {
  const symbol = getGenderSymbol(gender);
  if (!symbol) return null;
  return (
    <span
      className={cn(
        'font-sans font-black leading-none',
        gender === 0 ? 'text-sky-600' : 'text-rose-500',
        className,
      )}
      aria-label={gender === 0 ? '雄性' : '雌性'}
    >
      {symbol}
    </span>
  );
}
