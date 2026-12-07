import { ReleaseNotesModal } from '@/components/ReleaseNotesModal';
import { useManualReleaseChecker } from '@/hooks/useManualReleaseChecker';
import { ExternalLink, Github } from 'lucide-react';
import { useRef } from 'react';
import { useNavigate } from 'react-router-dom';

export const Footer = () => {
  const { releases, showModal, closeModal } = useManualReleaseChecker();
  const navigate = useNavigate();
  const tapCountRef = useRef(0);
  const lastTapRef = useRef(0);

  const handleSecretTap = () => {
    const now = Date.now();
    if (now - lastTapRef.current > 2000) {
      tapCountRef.current = 0;
    }
    lastTapRef.current = now;
    tapCountRef.current += 1;
    if (tapCountRef.current >= 5) {
      tapCountRef.current = 0;
      navigate('/pk3-editor');
    }
  };

  return (
    <>
      <footer className='mt-12 w-full bg-[#dcf1f1]'>
        {/* Pallet Town Shore (Grass & Sand) */}
        <div className='w-full opacity-90'>
          <div className='h-[3px] bg-[#78c850] w-full'></div>
          <div className='h-[4px] bg-[#f8d878] w-full'></div>
        </div>

        <div className='container mx-auto px-4 py-4 max-w-3xl'>
          <div className='flex flex-col md:flex-row justify-between items-center gap-4'>
            {/* Left side - App info */}
            <div className='flex items-center gap-4'>
              <div className='flex items-center gap-2'>
                <img
                  src={`${import.meta.env.BASE_URL}images/logo.svg`}
                  className='w-6 h-6 opacity-95 cursor-pointer hover:scale-105 transition-transform'
                  alt='Kanto'
                  onClick={handleSecretTap}
                />
                <span className='text-sm font-medium text-[#115e59]'>
                  FireRed & LeafGreen Pokédex
                </span>
              </div>
              <span className='text-xs text-[#115e59]/60'>© 2026</span>
            </div>

            {/* Center - Links */}
            <div className='flex items-center gap-6 text-sm'>
              <a
                href='https://github.com/HuskyHsu/kanto'
                target='_blank'
                rel='noopener noreferrer'
                className='flex items-center gap-1 text-[#134e4a] hover:text-[#0d9488] transition-colors'
              >
                <Github size={16} />
                GitHub
                <ExternalLink size={12} />
              </a>
            </div>

            {/* Right side - Additional info */}
            <div className='text-xs text-[#115e59]/60'>Made with ❤️ for Pokémon fans</div>
          </div>
        </div>
      </footer>

      {/* Release Notes Modal */}
      {releases.length > 0 && (
        <ReleaseNotesModal releases={releases} isOpen={showModal} onClose={closeModal} />
      )}
    </>
  );
};
