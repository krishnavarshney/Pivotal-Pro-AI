import { forwardRef, InputHTMLAttributes } from 'react';
import { cn } from './utils';

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange'> {
    onCheckedChange?: (checked: boolean) => void;
}

/** After Arc's checkbox, MIT, see arc/LICENSE. A browser checkbox with a tick that draws itself. */
export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(({ className, onCheckedChange, ...props }, ref) => (
    <span className={cn('relative inline-flex h-[18px] w-[18px] flex-shrink-0 transition-transform active:scale-95', className)}>
        <input
            type="checkbox" ref={ref} onChange={event => onCheckedChange?.(event.target.checked)} {...props}
            className="peer h-full w-full cursor-pointer appearance-none rounded-[5px] border border-muted-foreground bg-background transition-colors checked:border-primary checked:bg-primary hover:border-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50"
        />
        <svg aria-hidden viewBox="0 0 18 18" fill="none" className="pointer-events-none absolute inset-0 text-primary-foreground opacity-0 transition-[opacity,stroke-dashoffset] duration-150 ease-out [stroke-dashoffset:1] peer-checked:opacity-100 peer-checked:[stroke-dashoffset:0]">
            <path d="M4.25 9.25 L7.25 12.25 L13.75 5.75" pathLength={1} strokeDasharray={1} stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
        </svg>
    </span>
));
Checkbox.displayName = 'Checkbox';
