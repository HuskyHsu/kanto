import { trackCustomEvent } from '@/lib/analytics';
import { POKEMON_TYPES, type PokemonType } from '@/lib/constants/pokemon';

interface TypeFilterProps {
  selectedTypes: string[];
  onTypeChange: (types: string[]) => void;
}

export function TypeFilter({ selectedTypes, onTypeChange }: TypeFilterProps) {
  // Determine if all types are selected based on the selectedTypes prop
  const isAllSelected = selectedTypes.length === 0;

  const handleTypeClick = (type: PokemonType) => {
    let newTypes: string[];
    let action: string;

    if (isAllSelected) {
      // If all types are selected (none specifically chosen), select only this type
      newTypes = [type];
      action = 'type_filter_select';
    } else {
      if (selectedTypes.includes(type)) {
        // If this type is already selected, remove it
        newTypes = selectedTypes.filter((t) => t !== type);
        action = 'type_filter_deselect';
      } else {
        // If this type is not selected, add it to the selection
        newTypes = [...selectedTypes, type];
        action = 'type_filter_select';
      }
    }

    // Track type filter usage
    trackCustomEvent(action, {
      pokemon_type: type,
      selected_types: newTypes,
      total_selected: newTypes.length,
      previous_selection: selectedTypes,
    });

    onTypeChange(newTypes);
  };

  return (
    <div className='mb-4'>
      <h2 className='-ml-1 text-sm sm:text-base font-extrabold tracking-tight text-[#15181D] mb-2 flex items-center gap-1 font-sans'>
        <img
          src={`${import.meta.env.BASE_URL}images/type/PokemonBall_.png`}
          className='w-10 h-10'
        />
        Type Filter
      </h2>
      <div className='grid grid-cols-9 md:grid-cols-18 lg:grid-cols-22 gap-2'>
        {POKEMON_TYPES.map((type) => {
          const isSelected = isAllSelected || selectedTypes.includes(type);
          const isActivelySelected = !isAllSelected && selectedTypes.includes(type);
          const shouldFade =
            !isAllSelected && selectedTypes.length > 0 && !selectedTypes.includes(type);

          return (
            <button key={type}>
              <img
                src={`${import.meta.env.BASE_URL}/images/type/${type}.png`}
                alt={type}
                onClick={() => handleTypeClick(type)}
                className={`
                flex flex-col w-8 h-8 mb-1 items-center rounded-lg transition-all duration-150 cursor-pointer
                ${
                  isActivelySelected
                    ? 'ring-2 ring-[#15181D] ring-offset-2 scale-105 shadow-md'
                    : isSelected
                      ? 'border-blue-400 bg-blue-50 shadow-sm'
                      : 'border-gray-200 bg-white hover:border-gray-300'
                }
                ${shouldFade ? 'opacity-30' : 'opacity-100'}
                hover:scale-105 active:scale-95
              `}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}
