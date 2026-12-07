import { trackCustomEvent } from '@/lib/analytics';
import { cn } from '@/lib/utils';
import type { Pokedex } from '@/types/pokemon';

interface PokedexToggleProps {
  selectedPokedex: Pokedex;
  onPokedexChange: (Pokedex: Pokedex) => void;
}

function PokedexToggle({ selectedPokedex, onPokedexChange }: PokedexToggleProps) {
  const handleToggle = (targetPokedex: Pokedex) => {
    // Track Pokedex toggle
    trackCustomEvent('Pokedex_toggle', {
      new_state: targetPokedex,
      previous_state: selectedPokedex,
    });

    onPokedexChange(targetPokedex);
  };

  return (
    <div className='mb-4 flex gap-3 items-center font-sans'>
      <div className='flex flex-col justify-center h-10'>
        <div className='flex gap-2'>
          <button
            type='button'
            onClick={() => handleToggle('kanto')}
            className={cn(
              'relative px-4 py-2 text-xs uppercase font-bold tracking-wide leading-none rounded-full transition-all duration-150 cursor-pointer',
              'focus:outline-none focus:ring-2 focus:ring-[#469C43]/50 focus:ring-offset-2',
              'shadow-[0_2px_0_rgba(21,24,29,0.18)] ring-1 ring-[#15181D]/10 hover:-translate-y-0.5 hover:shadow-[0_3px_0_rgba(21,24,29,0.22)]',
              selectedPokedex === 'kanto'
                ? 'bg-linear-to-r from-[#D63427] to-[#469C43] text-white'
                : 'bg-white/95 text-slate-700 hover:text-[#15181D] hover:bg-white',
            )}
          >
            Kanto
          </button>
          <button
            type='button'
            onClick={() => handleToggle('johto')}
            className={cn(
              'relative px-4 py-2 text-xs uppercase font-bold tracking-wide leading-none rounded-full transition-all duration-150 cursor-pointer',
              'focus:outline-none focus:ring-2 focus:ring-[#469C43]/50 focus:ring-offset-2',
              'shadow-[0_2px_0_rgba(21,24,29,0.18)] ring-1 ring-[#15181D]/10 hover:-translate-y-0.5 hover:shadow-[0_3px_0_rgba(21,24,29,0.22)]',
              selectedPokedex === 'johto'
                ? 'bg-linear-to-r from-[#FFDF00] via-[#C0C0C0] to-violet-600 text-white'
                : 'bg-white/95 text-slate-700 hover:text-[#15181D] hover:bg-white',
            )}
          >
            Johto
          </button>
          <button
            type='button'
            onClick={() => handleToggle('hoenn')}
            className={cn(
              'relative px-4 py-2 text-xs uppercase font-bold tracking-wide leading-none rounded-full transition-all duration-150 cursor-pointer',
              'focus:outline-none focus:ring-2 focus:ring-[#469C43]/50 focus:ring-offset-2',
              'shadow-[0_2px_0_rgba(21,24,29,0.18)] ring-1 ring-[#15181D]/10 hover:-translate-y-0.5 hover:shadow-[0_3px_0_rgba(21,24,29,0.22)]',
              selectedPokedex === 'hoenn'
                ? 'bg-linear-to-r from-red-600 via-blue-600 to-green-600 text-white'
                : 'bg-white/95 text-slate-700 hover:text-[#15181D] hover:bg-white',
            )}
          >
            Hoenn
          </button>
        </div>
      </div>
    </div>
  );
}

export default PokedexToggle;
export type { Pokedex };
