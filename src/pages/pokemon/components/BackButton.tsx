import { ArrowLeft } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

export default function BackButton() {
  const navigate = useNavigate();
  const [referrer, setReferrer] = useState<string | null>(null);

  useEffect(() => {
    // Store the referrer when component mounts
    // This will be the page that brought us to this Pokemon detail page
    const storedReferrer = sessionStorage.getItem('pokemonListReferrer');
    if (storedReferrer) {
      setReferrer(storedReferrer);
    }
  }, []);

  const handleBack = () => {
    // If we have a stored referrer that looks like the home page (with or without filters)
    // navigate back to it to preserve filters
    if (referrer && (referrer === '/' || referrer.startsWith('/?'))) {
      navigate(referrer);
    } else {
      // Otherwise, just go to home
      navigate('/');
    }
  };

  return (
    <button
      onClick={handleBack}
      className='inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-sans font-bold text-[#15181D] bg-white/95 ring-1 ring-[#15181D]/10 rounded-full hover:bg-white hover:-translate-y-0.5 transition-all duration-150 shadow-[0_2px_0_rgba(21,24,29,0.16)] hover:shadow-[0_3px_0_rgba(21,24,29,0.2)] active:translate-y-0 active:shadow-none cursor-pointer'
    >
      <ArrowLeft size={16} className='stroke-2.5' />
      Back
    </button>
  );
}
