import { cn } from '@/lib/utils';
import { Link } from 'lucide-react';
import React from 'react';

interface ShareButtonProps {
  title?: string;
  text?: string;
  url?: string;
  className?: string;
}

const ShareButton = React.forwardRef<HTMLButtonElement, ShareButtonProps>(
  ({ title = '', text = '', url = '', className = '', ...props }, ref) => {
    const handleShare = async () => {
      // Use current URL if no URL is provided
      const shareUrl = url || window.location.href;
      const fullText = text || title || document.title;

      // Check if navigator.share is supported
      if (navigator.share) {
        try {
          await navigator.share({
            title: title || document.title,
            text: `${fullText}\n`,
            url: shareUrl,
          });
        } catch (error) {
          // User cancelled the share or an error occurred
          console.log('Error sharing:', error);
        }
      } else {
        // Fallback: copy to clipboard
        try {
          await navigator.clipboard.writeText(shareUrl);
          alert('URL copied to clipboard!');
        } catch (error) {
          console.log('Error copying to clipboard:', error);
          // Ultimate fallback: show alert with URL
          alert(`Share this URL: ${shareUrl}`);
        }
      }
    };

    return (
      <button
        ref={ref}
        onClick={handleShare}
        type='button'
        className={cn(
          'w-10 h-10 flex items-center justify-center rounded-full bg-white/95 ring-1 ring-[#15181D]/10 shadow-[0_2px_0_rgba(21,24,29,0.16)] hover:-translate-y-0.5 hover:shadow-[0_3px_0_rgba(21,24,29,0.2)] hover:bg-white active:translate-y-0 active:shadow-none transition-all cursor-pointer group flex-shrink-0',
          className,
        )}
        title='Share Page'
        aria-label='Share Page'
        {...props}
      >
        <Link size={18} className='text-rose-500 group-hover:scale-110 transition-transform' />
      </button>
    );
  },
);

ShareButton.displayName = 'ShareButton';

export { ShareButton };
export type { ShareButtonProps };
