import { trackCustomEvent } from '@/lib/analytics';
import { cn } from '@/lib/utils';
import { useLocation, useNavigate } from 'react-router-dom';

export default function PageViewToggle() {
  const location = useLocation();
  const navigate = useNavigate();
  const currentView = location.pathname.includes('pk3-editor')
    ? 'pk3-editor'
    : location.pathname.includes('moves')
      ? 'moves'
      : location.pathname.includes('locations')
        ? 'locations'
        : 'pokemon';

  const handleToggle = (view: 'pokemon' | 'moves' | 'locations') => {
    if (view === currentView) return;

    trackCustomEvent('Page_view_toggle', {
      new_view: view,
      previous_view: currentView,
    });

    if (view === 'moves') {
      navigate('/moves');
    } else if (view === 'locations') {
      navigate('/locations');
    } else {
      navigate('/');
    }
  };

  return (
    <div className='mb-5 flex gap-3 items-center font-sans'>
      <div className='flex flex-col justify-center h-10'>
        <div className='flex gap-2.5 w-full'>
          <button
            type='button'
            onClick={() => handleToggle('pokemon')}
            className={cn(
              'relative flex items-center justify-start gap-2 pl-2 pr-4 py-1.5 text-xs sm:text-sm uppercase font-bold tracking-tight leading-none rounded-full transition-all duration-150 cursor-pointer whitespace-nowrap',
              'focus:outline-none focus:ring-2 focus:ring-[#469C43]/50 focus:ring-offset-2',
              'shadow-[0_2px_0_rgba(21,24,29,0.18)] ring-1 ring-[#15181D]/10 hover:-translate-y-0.5 hover:shadow-[0_3px_0_rgba(21,24,29,0.22)]',
              currentView === 'pokemon'
                ? 'bg-[#15181D] text-white'
                : 'bg-white/95 text-slate-700 hover:text-[#15181D] hover:bg-white',
            )}
          >
            <img
              src={`${import.meta.env.BASE_URL}images/type/PokemonBall_.png`}
              className='w-6 h-6 sm:w-7 sm:h-7 object-contain flex-shrink-0'
            />
            <span>Pokemon</span>
          </button>
          <button
            type='button'
            onClick={() => handleToggle('moves')}
            className={cn(
              'relative flex items-center justify-start gap-2 pl-2 pr-4 py-1.5 text-xs sm:text-sm uppercase font-bold tracking-tight leading-none rounded-full transition-all duration-150 cursor-pointer whitespace-nowrap',
              'focus:outline-none focus:ring-2 focus:ring-[#469C43]/50 focus:ring-offset-2',
              'shadow-[0_2px_0_rgba(21,24,29,0.18)] ring-1 ring-[#15181D]/10 hover:-translate-y-0.5 hover:shadow-[0_3px_0_rgba(21,24,29,0.22)]',
              currentView === 'moves'
                ? 'bg-[#15181D] text-white'
                : 'bg-white/95 text-slate-700 hover:text-[#15181D] hover:bg-white',
            )}
          >
            <img
              src={`${import.meta.env.BASE_URL}images/type/Move_.png`}
              className='w-6 h-6 sm:w-7 sm:h-7 object-contain flex-shrink-0'
            />
            <span>Moves</span>
          </button>
          <button
            type='button'
            onClick={() => handleToggle('locations')}
            className={cn(
              'relative flex items-center justify-start gap-2 pl-2 pr-4 py-1.5 text-xs sm:text-sm uppercase font-bold tracking-tight leading-none rounded-full transition-all duration-150 cursor-pointer whitespace-nowrap',
              'focus:outline-none focus:ring-2 focus:ring-[#469C43]/50 focus:ring-offset-2',
              'shadow-[0_2px_0_rgba(21,24,29,0.18)] ring-1 ring-[#15181D]/10 hover:-translate-y-0.5 hover:shadow-[0_3px_0_rgba(21,24,29,0.22)]',
              currentView === 'locations'
                ? 'bg-[#15181D] text-white'
                : 'bg-white/95 text-slate-700 hover:text-[#15181D] hover:bg-white',
            )}
          >
            <img
              src={`${import.meta.env.BASE_URL}images/type/TownMap.png`}
              className='w-6 h-6 sm:w-7 sm:h-7 object-contain flex-shrink-0'
            />
            <span>Locations</span>
          </button>
        </div>
      </div>
    </div>
  );
}
