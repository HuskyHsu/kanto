import PageViewToggle from '@/components/PageViewToggle';
import { useAbilityToggle } from '@/hooks/useAbilityToggle';
import { useEVToggle } from '@/hooks/useEVToggle';
import { usePokemonData } from '@/hooks/usePokemonData';
import { usePokemonFilter } from '@/hooks/usePokemonFilter';
import { useShinyToggle } from '@/hooks/useShinyToggle';
import { ChevronDown, SlidersHorizontal } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  AbilityToggle,
  EVFilter,
  EVToggle,
  FinalFormToggle,
  PageContent,
  PageHeader,
  PokedexToggle,
  SearchFilter,
  ShinyToggle,
  TypeFilter,
} from './components';

function Home() {
  const { pokemonList, loading, error } = usePokemonData();
  const {
    selectedTypes,
    setSelectedTypes,
    searchKeyword,
    setSearchKeyword,
    isFinalFormOnly,
    toggleFinalFormOnly,
    selectedPokedex,
    setSelectedPokedex,
    filteredPokemonList,
    selectedEVStat,
    setSelectedEVStat,
  } = usePokemonFilter(pokemonList);
  const { isShiny, toggleShiny } = useShinyToggle();
  const { isShowEV, toggleEV } = useEVToggle();
  const { isShowAbility, toggleAbility } = useAbilityToggle();
  const [isMobileFiltersOpen, setIsMobileFiltersOpen] = useState(false);

  const activeFilterCount =
    selectedTypes.length +
    (isShiny ? 1 : 0) +
    (isFinalFormOnly ? 1 : 0) +
    (isShowAbility ? 1 : 0) +
    (isShowEV ? 1 : 0);

  useEffect(() => {
    document.title = 'FireRed & LeafGreen Pokédex';
  }, []);

  return (
    <div className='space-y-6'>
      <PageHeader />
      <PageViewToggle />
      <PokedexToggle selectedPokedex={selectedPokedex} onPokedexChange={setSelectedPokedex} />
      <SearchFilter searchKeyword={searchKeyword} onSearchChange={setSearchKeyword} />

      {/* Mobile collapsible advanced filters toggle */}
      <div className='md:hidden'>
        <button
          type='button'
          onClick={() => setIsMobileFiltersOpen((prev) => !prev)}
          className='inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/95 ring-1 ring-[#15181D]/10 shadow-[0_2px_0_rgba(21,24,29,0.16)] text-xs font-sans font-bold text-[#15181D] cursor-pointer transition-all active:translate-y-px'
        >
          <SlidersHorizontal className='w-3.5 h-3.5 text-[#469C43]' />
          <span>Filters</span>
          {activeFilterCount > 0 && (
            <span className='px-1.5 py-0.5 rounded-full bg-[#15181D] text-white text-[10px] leading-none'>
              {activeFilterCount}
            </span>
          )}
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-500 transition-transform duration-150 ${
              isMobileFiltersOpen ? 'rotate-180' : ''
            }`}
          />
        </button>
      </div>

      {/* Advanced Filters (collapsible on mobile, always shown on md+) */}
      <div className={`${isMobileFiltersOpen ? 'block' : 'hidden'} md:block space-y-4`}>
        <TypeFilter selectedTypes={selectedTypes} onTypeChange={setSelectedTypes} />
        <div className='flex gap-y-0 gap-x-4 mb-2 flex-wrap'>
          <ShinyToggle isShiny={isShiny} onToggle={toggleShiny} />
          <FinalFormToggle isFinalFormOnly={isFinalFormOnly} onToggle={toggleFinalFormOnly} />
          <AbilityToggle isShowAbility={isShowAbility} onToggle={toggleAbility} />
          <EVToggle isShowEV={isShowEV} onToggle={toggleEV} />
        </div>
        {isShowEV && <EVFilter selectedEVStat={selectedEVStat} onSelectEVStat={setSelectedEVStat} />}
      </div>
      <PageContent
        loading={loading}
        error={error}
        pokemonList={filteredPokemonList}
        isShiny={isShiny}
        isShowEV={isShowEV}
        isShowAbility={isShowAbility}
      />
    </div>
  );
}

export default Home;
