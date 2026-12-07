import React, { useEffect } from 'react';
import { useCompanion } from '@/contexts/CompanionContext';
import { TeamTab } from './TeamTab';
import { X } from 'lucide-react';

export const CompanionDrawer: React.FC = () => {
  const { isOpen, setIsOpen } = useCompanion();

  // Handle ESC key to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, setIsOpen]);

  if (!isOpen) return null;

  return (
    <div className='fixed inset-0 z-50 overflow-hidden pointer-events-none'>
      {/* Backdrop */}
      <div
        onClick={() => setIsOpen(false)}
        className='absolute inset-0 bg-slate-900/15 backdrop-blur-[1px] transition-opacity animate-fade-in pointer-events-auto'
      />

      {/* Modern Geometric Companion Drawer Panel */}
      <div className='absolute inset-y-0 right-0 max-w-full flex pointer-events-auto'>
        <div className='w-[236px] bg-[#F4FAF6] shadow-2xl flex flex-col border-l border-[#15181D]/10 animate-slide-left'>
          {/* Header with FireRed-to-LeafGreen accent bar */}
          <div className='px-3.5 py-2.5 bg-white/95 border-b border-[#15181D]/10 flex items-center justify-between shrink-0 relative pl-4 before:content-[""] before:absolute before:left-0 before:top-[20%] before:h-[60%] before:w-1 before:rounded-r-full before:bg-linear-to-b before:from-[#D63427] before:to-[#469C43]'>
            <div className='flex items-center gap-1.5'>
              <h2 className='font-sans text-xs font-black text-[#15181D] tracking-wide uppercase'>
                COMPANION
              </h2>
            </div>
            <button
              onClick={() => setIsOpen(false)}
              className='w-7 h-7 flex items-center justify-center rounded-full bg-white ring-1 ring-[#15181D]/10 text-slate-600 hover:text-[#15181D] shadow-[0_2px_0_rgba(21,24,29,0.12)] hover:-translate-y-0.5 active:translate-y-0 active:shadow-none transition-all cursor-pointer'
              title='關閉 (ESC)'
            >
              <X className='w-3.5 h-3.5 stroke-2.5' />
            </button>
          </div>

          {/* Unified Content Body: Team + Radar in One Page */}
          <div className='flex-1 overflow-y-auto'>
            <TeamTab />
          </div>
        </div>
      </div>
    </div>
  );
};
