import { useLanguage } from '@/contexts/LanguageContext';
import { cn } from '@/lib/utils';

interface LanguageToggleProps {
  className?: string;
}

export function LanguageToggle({ className = '' }: LanguageToggleProps) {
  const { displayLanguage, toggleLanguage } = useLanguage();

  return (
    <button
      onClick={toggleLanguage}
      type='button'
      className={cn(
        'w-10 h-10 flex items-center justify-center rounded-full bg-white/95 ring-1 ring-[#15181D]/10 shadow-[0_2px_0_rgba(21,24,29,0.16)] hover:-translate-y-0.5 hover:shadow-[0_3px_0_rgba(21,24,29,0.2)] hover:bg-white active:translate-y-0 active:shadow-none transition-all cursor-pointer group flex-shrink-0',
        className,
      )}
      title={`Switch Language (Current: ${displayLanguage.toUpperCase()})`}
      aria-label={`Switch Language (Current: ${displayLanguage.toUpperCase()})`}
    >
      <span className='font-sans text-xs font-extrabold tracking-tight text-[#15181D] group-hover:scale-110 transition-transform select-none'>
        {displayLanguage.toUpperCase()}
      </span>
    </button>
  );
}
