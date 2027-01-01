import { ChangeEvent, ComponentProps, FC, useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { ChevronProps, DayButtonProps, DayPicker, DropdownProps } from 'react-day-picker';
import { buttonVariants } from './Button';
import { SelectField } from './SelectField';
import { cn } from './utils';

const arrow = cn(buttonVariants({ variant: 'ghost', size: 'icon' }), 'absolute top-0 h-9 w-9 aria-disabled:pointer-events-none aria-disabled:opacity-50');

// Not inside Calendar, where each drawing would make them anew and close an open list
const Chevron = ({ orientation }: ChevronProps) => (orientation === 'left' ? <ChevronLeft size={16} /> : <ChevronRight size={16} />);

const Dropdown = ({ options = [], value, onChange, disabled, 'aria-label': label }: DropdownProps) => (
    <SelectField
        aria-label={label} className="h-9 min-w-0 flex-1 px-2 py-1 no-hover:h-10" disabled={disabled} value={Number(value)} options={options.map(option => [option.value, option.label, option.disabled])}
        // It reads only the value from the event of a native list
        onChange={next => onChange?.({ target: { value: String(next) } } as ChangeEvent<HTMLSelectElement>)}
    />
);

// The one day that the Tab key reaches. A popover gives it the focus.
const DayButton = ({ day: _day, modifiers, ...props }: DayButtonProps) => {
    const button = useRef<HTMLButtonElement>(null);
    useEffect(() => { if (modifiers.focused) button.current?.focus({ preventScroll: true }); }, [modifiers.focused]);
    return <button ref={button} data-autofocus={props.tabIndex === 0 || undefined} {...props} />;
};

/** One month of days, with lists for the month and the year. */
export const Calendar: FC<ComponentProps<typeof DayPicker>> = ({ className, classNames, components, ...props }) => (
    <DayPicker
        weekStartsOn={1} captionLayout="dropdown"
        formatters={{ formatMonthDropdown: month => month.toLocaleString(undefined, { month: 'short' }) }}
        className={cn('w-fit select-none [--cell:2.25rem] no-hover:[--cell:2.5rem]', className)}
        classNames={{
            months: 'relative', month: 'space-y-2',
            nav: '', button_previous: cn(arrow, 'left-0'), button_next: cn(arrow, 'right-0'),
            month_caption: 'flex h-9 no-hover:h-10 items-center justify-center px-10', dropdowns: 'flex w-full gap-1', caption_label: 'text-sm font-medium',
            month_grid: 'border-collapse', weekdays: 'flex', weekday: 'w-[--cell] py-1 text-center text-xs font-normal text-muted-foreground', week: 'mt-1 flex w-full',
            day: 'group/day relative h-[--cell] w-[--cell] p-0 text-center',
            day_button: 'grid h-full w-full place-items-center rounded-md text-sm tabular-nums hover:bg-accent focus-visible:relative focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-45',
            range_start: 'rounded-l-md bg-primary/15 [&>button]:!bg-primary [&>button]:font-semibold [&>button]:text-primary-foreground',
            range_middle: 'bg-primary/15 [&>button]:rounded-none',
            range_end: 'rounded-r-md bg-primary/15 [&>button]:!bg-primary [&>button]:font-semibold [&>button]:text-primary-foreground',
            hidden: 'invisible', ...classNames,
        }}
        components={{ Chevron, Dropdown, DayButton, ...components }}
        {...props}
    />
);
