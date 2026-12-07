import { PokemonTypes } from '@/components/pokemon';
import { POKEMON_TYPES } from '@/lib/constants/pokemon';
import { cn } from '@/lib/utils';

export const categoryMap = {
  water: 'Special',
  grass: 'Special',
  fire: 'Special',
  ice: 'Special',
  electric: 'Special',
  psychic: 'Special',
  dragon: 'Special',
  dark: 'Special',

  fighting: 'Physical',
  poison: 'Physical',
  ground: 'Physical',
  flying: 'Physical',
  bug: 'Physical',
  rock: 'Physical',
  ghost: 'Physical',
  steel: 'Physical',
  fairy: 'Physical',
  normal: 'Physical',
} as const;

interface MoveFilterProps {
  selectedType: string | null;
  onTypeChange: (type: string | null) => void;
  selectedCategory: string | null;
  onCategoryChange: (category: string | null) => void;
  isTM: boolean;
  onTMChange: (isTM: boolean) => void;
}

export default function MoveFilter({
  selectedType,
  onTypeChange,
  selectedCategory,
  onCategoryChange,
  isTM,
  onTMChange,
}: MoveFilterProps) {
  // All 18 Pokemon types mapped by physical/special
  const physicalTypes = POKEMON_TYPES.filter(
    (type) => categoryMap[type.toLowerCase() as keyof typeof categoryMap] === 'Physical'
  );
  const specialTypes = POKEMON_TYPES.filter(
    (type) => categoryMap[type.toLowerCase() as keyof typeof categoryMap] === 'Special'
  );


  const categories = ['Physical', 'Special', 'Status'];

  const toggleType = (type: string) => {
    onTypeChange(selectedType === type ? null : type);
  };

  const toggleCategory = (category: string) => {
    onCategoryChange(selectedCategory === category ? null : category);
  };

  return (
    <div className='mb-6 space-y-4'>
      <h2 className='-ml-1 text-sm sm:text-base font-extrabold tracking-tight text-[#15181D] mb-2 flex items-center gap-1 font-sans'>
        <img
          src={`${import.meta.env.BASE_URL}images/type/Move_.png`}
          className='w-10 h-10'
        />
        Type Filter
      </h2>
      <div className='flex flex-col gap-3'>
        <div className='flex flex-wrap gap-2 items-center'>
          <div className='w-full sm:w-20 shrink-0 text-xs font-bold text-slate-600 font-sans flex items-center gap-1.5' title='Physical'>
            <PokemonTypes types={['Physical']} className='w-6 h-6' />
            <span>Physical</span>
          </div>
          {physicalTypes.map((type) => {
            const isSelected = selectedType === type;
            const shouldFade = selectedType !== null && !isSelected;

            return (
              <button
                key={type}
                onClick={() => toggleType(type)}
                className={cn(
                  'flex items-center justify-center rounded-lg transition-all duration-150 cursor-pointer',
                  isSelected && 'ring-2 ring-[#15181D] ring-offset-2 scale-105 shadow-md',
                  shouldFade ? 'opacity-30' : 'opacity-100',
                  'hover:scale-110 active:scale-90',
                )}
                title={type}
              >
                <PokemonTypes types={[type]} className='w-8 h-8' />
              </button>
            );
          })}
        </div>

        <div className='flex flex-wrap gap-2 items-center'>
          <div className='w-full sm:w-20 shrink-0 text-xs font-bold text-slate-600 font-sans flex items-center gap-1.5' title='Special'>
            <PokemonTypes types={['Special']} className='w-6 h-6' />
            <span>Special</span>
          </div>
          {specialTypes.map((type) => {
            const isSelected = selectedType === type;
            const shouldFade = selectedType !== null && !isSelected;

            return (
              <button
                key={type}
                onClick={() => toggleType(type)}
                className={cn(
                  'flex items-center justify-center rounded-lg transition-all duration-150 cursor-pointer',
                  isSelected && 'ring-2 ring-[#15181D] ring-offset-2 scale-105 shadow-md',
                  shouldFade ? 'opacity-30' : 'opacity-100',
                  'hover:scale-110 active:scale-90',
                )}
                title={type}
              >
                <PokemonTypes types={[type]} className='w-8 h-8' />
              </button>
            );
          })}
        </div>
      </div>

      <h2 className='-ml-1 text-sm sm:text-base font-extrabold tracking-tight text-[#15181D] mb-2 flex items-center gap-1 font-sans'>
        <img
          src={`${import.meta.env.BASE_URL}images/type/Move_.png`}
          className='w-10 h-10'
        />
        Category Filter
      </h2>
      <div className='flex flex-wrap gap-2 items-center'>
        {categories.map((category) => {
          const isSelected = selectedCategory === category;
          const shouldFade = selectedCategory !== null && !isSelected;

          return (
            <button
              key={category}
              onClick={() => toggleCategory(category)}
              className={cn(
                'flex items-center justify-center rounded-lg transition-all duration-100',
                'border-gray-200 bg-white hover:border-gray-300 border',
                shouldFade ? 'opacity-30' : 'opacity-100',
                'hover:scale-110 active:scale-90',
              )}
              title={category}
            >
              <PokemonTypes types={[category]} className='w-8 h-8' />
            </button>
          );
        })}
      </div>

      <div className='flex gap-2.5 items-center font-sans'>
        <div className='flex flex-col justify-center h-10'>
          <button
            type='button'
            onClick={() => onTMChange(!isTM)}
            className={cn(
              'relative inline-flex h-6 w-11 items-center rounded-full',
              'transition-colors duration-150 cursor-pointer',
              'focus:outline-none shadow-[0_2px_0_rgba(21,24,29,0.16)] ring-1 ring-[#15181D]/12',
              isTM ? 'bg-[#469C43]' : 'bg-white/95',
            )}
            role='switch'
            aria-checked={isTM}
          >
            <span
              className={cn(
                'inline-block h-4 w-4 transform transition-transform duration-150 rounded-full',
                isTM ? 'translate-x-6 bg-white' : 'translate-x-1 bg-[#469C43]',
              )}
            />
          </button>
        </div>
        <span className='text-xs text-[#15181D] font-bold leading-none'>TM</span>
      </div>

    </div>
  );
}
