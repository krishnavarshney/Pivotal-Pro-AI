import { FC, ReactNode, useId } from 'react';
import { cn, labelClasses } from './utils';

/** After Arc's switch, MIT, see arc/LICENSE. */
export const ToggleSwitch: FC<{ label: ReactNode; enabled: boolean; onChange: (enabled: boolean) => void; disabled?: boolean; }> = ({ label, enabled, onChange, disabled = false }) => {
    const id = useId();
    return (
    <div className="flex items-center justify-between gap-4">
         <label id={id} className={cn(labelClasses, "cursor-pointer select-none", disabled ? "cursor-not-allowed opacity-50" : "")} onClick={() => !disabled && onChange(!enabled)}>{label}</label>
        <button
            type="button"
            onClick={() => onChange(!enabled)}
            className={cn('group relative inline-flex after:absolute after:-inset-2 after:content-[""] h-6 w-[42px] shrink-0 cursor-pointer items-center rounded-full border p-[2px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50', enabled ? 'border-primary bg-primary' : 'border-transparent bg-muted-foreground/70')}
            role="switch"
            aria-labelledby={id}
            aria-checked={enabled}
            disabled={disabled}
        >
            {/* Held down, it stretches to where it will go */}
            <span
                aria-hidden="true"
                className={cn('pointer-events-none block h-[18px] w-[18px] rounded-full transition-[transform,width] duration-150 ease-out group-enabled:group-active:w-[23px]', enabled ? 'translate-x-[18px] bg-primary-foreground group-enabled:group-active:translate-x-[13px]' : 'bg-background')}
            />
        </button>
    </div>
    );
};
