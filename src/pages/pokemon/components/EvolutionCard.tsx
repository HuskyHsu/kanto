import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { DetailedPokemon } from '@/types/pokemon';
import { Evolution } from './Evolution';

interface EvolutionCardProps {
  pokemon: DetailedPokemon;
  onPokemonChange: (newLink: string) => Promise<void>;
}

export default function EvolutionCard({ pokemon, onPokemonChange }: EvolutionCardProps) {
  return (
    <Card className='lg:col-span-2 border-0 ring-1 ring-[#15181D]/10 rounded-2xl bg-white/95 shadow-[0_3px_0_rgba(21,24,29,0.12)]'>
      <CardHeader>
        <CardTitle className='font-sans font-black text-base sm:text-xl uppercase tracking-tight text-[#15181D] relative pl-4 before:content-[""] before:absolute before:left-0 before:top-[15%] before:h-[70%] before:w-1 before:rounded-full before:bg-linear-to-b before:from-[#D63427] before:to-[#469C43]'>
          Evolution Chain
        </CardTitle>
      </CardHeader>
      <CardContent className='font-mono tracking-tighter'>
        <div className='flex justify-center'>
          <Evolution pokemon={pokemon} onPokemonChange={onPokemonChange} />
        </div>
      </CardContent>
    </Card>
  );
}
