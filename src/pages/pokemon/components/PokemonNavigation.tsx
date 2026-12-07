import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useState } from 'react';

import { fetchPokemonData } from '@/services/pokemonService';
import type { Pokemon } from '@/types/pokemon';

interface PokemonNavigationProps {
  currentPokemonLink: string;
  onPokemonChange: (newLink: string) => Promise<void>;
}

function PokemonNavigation({ currentPokemonLink, onPokemonChange }: PokemonNavigationProps) {
  const [pokemonList, setPokemonList] = useState<Pokemon[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(-1);
  const [loading, setLoading] = useState(true);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const loadPokemonList = async () => {
      try {
        const data = await fetchPokemonData();
        setPokemonList(data);

        // Find current Pokemon index
        const index = data.findIndex((pokemon) => pokemon.pid.toString() === currentPokemonLink);
        setCurrentIndex(index);
      } catch (error) {
        console.error('Failed to load Pokemon list:', error);
      } finally {
        setLoading(false);
      }
    };

    loadPokemonList();
  }, [currentPokemonLink]);

  // Check screen size for responsive navigation
  useEffect(() => {
    const checkScreenSize = () => {
      setIsMobile(window.innerWidth < 768); // md breakpoint in Tailwind
    };

    // Check initial screen size
    checkScreenSize();

    // Add event listener for window resize
    window.addEventListener('resize', checkScreenSize);

    // Cleanup event listener
    return () => window.removeEventListener('resize', checkScreenSize);
  }, []);

  if (loading || currentIndex === -1) {
    return null;
  }

  // Get navigation Pokemon - responsive count based on screen size
  const getNavigationPokemon = () => {
    const navPokemon: Pokemon[] = [];
    const totalPokemon = pokemonList.length;
    const sideCount = isMobile ? 2 : 3; // Mobile: 2 on each side, Desktop: 3 on each side

    for (let i = -sideCount; i <= sideCount; i++) {
      let index = currentIndex + i;

      // Handle circular navigation
      if (index < 0) {
        index = totalPokemon + index;
      } else if (index >= totalPokemon) {
        index = index - totalPokemon;
      }

      navPokemon.push(pokemonList[index]);
    }

    return navPokemon;
  };

  const navigationPokemon = getNavigationPokemon();
  const totalPokemon = pokemonList.length;

  // Get previous and next Pokemon for arrow navigation
  const getPreviousPokemon = () => {
    const prevIndex = currentIndex - 1 < 0 ? totalPokemon - 1 : currentIndex - 1;
    return pokemonList[prevIndex];
  };

  const getNextPokemon = () => {
    const nextIndex = currentIndex + 1 >= totalPokemon ? 0 : currentIndex + 1;
    return pokemonList[nextIndex];
  };

  const previousPokemon = getPreviousPokemon();
  const nextPokemon = getNextPokemon();

  const handlePokemonNavigation = (pokemonLink: string) => {
    onPokemonChange(pokemonLink);
  };

  return (
    <div className='flex items-center justify-between md:justify-center gap-2 md:gap-4 py-3 px-2.5 md:px-5 bg-white/95 rounded-2xl ring-1 ring-[#15181D]/10 shadow-[0_3px_0_rgba(21,24,29,0.12)]'>
      {/* Previous Arrow */}
      <button
        onClick={() => handlePokemonNavigation(previousPokemon.pid.toString())}
        className='flex shrink-0 items-center justify-center w-9 h-9 md:w-10 md:h-10 rounded-full bg-white ring-1 ring-[#15181D]/12 shadow-[0_2px_0_rgba(21,24,29,0.14)] hover:bg-[#F5F7FA] hover:ring-[#15181D]/25 active:translate-y-[1px] active:shadow-none transition-all duration-150 cursor-pointer'
        title={`to ${previousPokemon.name.zh}`}
      >
        <ChevronLeft className='w-5 h-5 text-[#15181D] stroke-[2.5]' />
      </button>

      {/* Pokemon Navigation List */}
      <div className={`flex items-center gap-2`}>
        {navigationPokemon.map((pokemon, index) => {
          const sideCount = isMobile ? 2 : 3;
          const isCurrent = index === sideCount; // Middle item is current (mobile: index 2, desktop: index 3)

          const pokemonNumber = pokemon.pid.toString().padStart(3, '0');

          return (
            <button
              key={pokemon.pid}
              onClick={() => handlePokemonNavigation(pokemon.pid.toString())}
              className={`flex flex-col flex-1 min-w-0 md:flex-none items-center p-1.5 md:p-2 rounded-xl transition-all duration-150 ${
                isCurrent
                  ? 'bg-amber-50 ring-2 ring-amber-400 shadow-[0_3px_0_rgba(245,158,11,0.45)] scale-105 z-10'
                  : 'bg-transparent hover:bg-slate-100/80 hover:scale-105'
              }`}
              title={pokemon.name.zh}
            >
              {/* Pokemon Icon */}
              <div
                className={`${
                  isMobile ? 'w-10 h-10' : 'w-12 h-12'
                } flex items-center justify-center`}
              >
                <img
                  src={`${import.meta.env.BASE_URL}images/pmIcon/${pokemon.pid}.png`}
                  alt={pokemon.name.zh}
                  className='w-full h-full object-contain [image-rendering:pixelated] drop-shadow-[0_2px_0_rgba(0,0,0,0.1)]'
                  onError={(e) => {
                    // Fallback to a placeholder or hide image
                    e.currentTarget.style.display = 'none';
                  }}
                />
              </div>

              {/* Pokemon Name */}
              <div
                className={`text-[10px] md:text-xs text-center mt-1 font-mono tracking-tighter w-full overflow-hidden`}
              >
                <div className='text-slate-500 font-bold'>#{pokemonNumber}</div>
                <div
                  className={`font-bold truncate ${isCurrent ? 'text-amber-800' : 'text-slate-700'}`}
                >
                  {pokemon.name.zh}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Next Arrow */}
      <button
        onClick={() => handlePokemonNavigation(String(nextPokemon.pid))}
        className='flex shrink-0 items-center justify-center w-9 h-9 md:w-10 md:h-10 rounded-full bg-white ring-1 ring-[#15181D]/12 shadow-[0_2px_0_rgba(21,24,29,0.14)] hover:bg-[#F5F7FA] hover:ring-[#15181D]/25 active:translate-y-[1px] active:shadow-none transition-all duration-150 cursor-pointer'
        title={`to ${nextPokemon.name.zh}`}
      >
        <ChevronRight className='w-5 h-5 text-[#15181D] stroke-[2.5]' />
      </button>
    </div>
  );
}

export default PokemonNavigation;
