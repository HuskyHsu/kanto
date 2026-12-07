import { trackCustomEvent } from '@/lib/analytics';
import { cn } from '@/lib/utils';

interface FinalFormToggleProps {
  isFinalFormOnly: boolean;
  onToggle: () => void;
}

function FinalFormToggle({ isFinalFormOnly, onToggle }: FinalFormToggleProps) {
  const handleToggle = () => {
    // Track final form toggle
    trackCustomEvent('final_form_toggle', {
      new_state: !isFinalFormOnly,
      previous_state: isFinalFormOnly,
    });

    onToggle();
  };

  return (
    <div className='flex gap-2.5 items-center font-sans'>
      <div className='flex flex-col justify-center h-10'>
        <button
          type='button'
          onClick={handleToggle}
          className={cn(
            'relative inline-flex h-6 w-11 items-center rounded-full',
            'transition-colors duration-150 cursor-pointer',
            'focus:outline-none shadow-[0_2px_0_rgba(21,24,29,0.16)] ring-1 ring-[#15181D]/12',
            isFinalFormOnly ? 'bg-[#469C43]' : 'bg-white/95',
          )}
          role='switch'
          aria-checked={isFinalFormOnly}
        >
          <span
            className={cn(
              'inline-block h-4 w-4 transform transition-transform duration-150 rounded-full',
              isFinalFormOnly ? 'translate-x-6 bg-white' : 'translate-x-1 bg-[#469C43]',
            )}
          />
        </button>
      </div>
      <span className='text-xs text-[#15181D] font-bold leading-none'>Final Form</span>
    </div>
  );
}

export default FinalFormToggle;
