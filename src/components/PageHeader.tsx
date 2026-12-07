import { Link, useLocation } from 'react-router-dom';

interface PageHeaderProps {
  title?: string;
  className?: string;
}

export function PageHeader({ title, className = '' }: PageHeaderProps) {
  const location = useLocation();

  const displayTitle =
    title ??
    (location.pathname.includes('/locations')
      ? 'Locations'
      : location.pathname.includes('/moves')
        ? 'Move List'
        : 'FireRed & LeafGreen Pokédex');

  const isLocations = location.pathname.includes('/locations');
  const isMoves = location.pathname.includes('/moves');
  const hasCustomTitle = Boolean(title);

  const headerLogoSrc = isLocations
    ? `${import.meta.env.BASE_URL}images/logo-locations.svg`
    : isMoves
      ? `${import.meta.env.BASE_URL}images/logo-moves.svg`
      : `${import.meta.env.BASE_URL}images/logo-header.svg`;

  return (
    <div className={`flex items-center justify-between gap-2 ${className}`}>
      <h1 className='min-w-0 flex-1'>
        <Link
          to='/'
          className='inline-flex items-center gap-2 sm:gap-3 max-w-full group'
        >
          {hasCustomTitle ? (
            <>
              <img
                src={`${import.meta.env.BASE_URL}images/logo.svg`}
                className='w-12 h-12 sm:w-14 sm:h-14 md:w-16 md:h-16 flex-shrink-0 transition-transform group-hover:scale-105'
                alt='Pokemon Logo'
              />
              <div className='flex flex-col min-w-0 [text-shadow:0_1px_0_rgba(255,255,255,0.85)]'>
                <span className='font-sans font-black text-lg sm:text-2xl md:text-3xl tracking-tight text-slate-800 leading-none truncate'>
                  {displayTitle}
                </span>
                <span className='font-sans font-bold text-xs sm:text-sm md:text-base tracking-tight leading-tight mt-0.5 whitespace-nowrap'>
                  <span className='text-[#D63427]'>FireRed</span>
                  <span className='text-slate-600'> &amp; </span>
                  <span className='text-[#2E7D32]'>LeafGreen</span>
                </span>
              </div>
            </>
          ) : (
            <img
              src={headerLogoSrc}
              className='h-16 sm:h-[72px] md:h-20 w-auto max-w-full transition-transform group-hover:scale-[1.02]'
              alt={displayTitle}
            />
          )}
        </Link>
      </h1>

      {/* Reservation spacer: aligns header with fixed top-right action buttons on mobile/desktop */}
      <div className='w-[154px] sm:w-[176px] flex-shrink-0 h-10' aria-hidden='true' />
    </div>
  );
}

export default PageHeader;
