import { CompanionDrawer, CompanionTrigger } from '@/components/companion';
import { Footer } from '@/components/Footer';
import { LanguageToggle } from '@/components/LanguageToggle';
import PWAInstallButton from '@/components/PWAInstallButton';
import { ShareButton } from '@/components/ui/share-button';
import { ArrowUp } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';

function MainLayout() {
  const [showScrollTop, setShowScrollTop] = useState(false);

  useEffect(() => {
    const onScroll = () => setShowScrollTop(window.scrollY > 360);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return (
    <div
      className='min-h-screen flex flex-col bg-[#C8E8D4]'
      style={{
        backgroundImage: [
          'linear-gradient(to right, rgba(21, 80, 45, 0.08) 1px, transparent 1px)',
          'linear-gradient(to bottom, rgba(21, 80, 45, 0.08) 1px, transparent 1px)',
        ].join(', '),
        backgroundSize: '24px 24px',
      }}
    >
      {/* Floating action bar: fixed on all screens so it is always accessible regardless of scroll position */}
      <div className='fixed top-3 right-4 sm:right-6 md:top-4 md:right-8 z-40 flex items-center gap-1.5 sm:gap-2'>
        <PWAInstallButton />
        <ShareButton />
        <LanguageToggle />
        <CompanionTrigger />
      </div>

      {/* <Navigation /> */}
      <main className='container mx-auto p-4 md:p-8 max-w-6xl flex-1'>
        <Outlet />
      </main>
      <Footer />

      {/* Companion Drawer */}
      <CompanionDrawer />

      {/* Scroll to Top Button */}
      {showScrollTop && (
        <button
          type='button'
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label='Scroll to top'
          title='回到頂部'
          className='fixed bottom-5 right-5 z-40 w-10 h-10 flex items-center justify-center rounded-full bg-white/95 ring-1 ring-[#15181D]/12 shadow-[0_2px_0_rgba(21,24,29,0.18)] text-[#15181D] hover:-translate-y-0.5 hover:shadow-[0_3px_0_rgba(21,24,29,0.22)] active:translate-y-0 active:shadow-none transition-all cursor-pointer'
        >
          <ArrowUp className='w-4 h-4 stroke-2.5' />
        </button>
      )}
    </div>
  );
}

export default MainLayout;
