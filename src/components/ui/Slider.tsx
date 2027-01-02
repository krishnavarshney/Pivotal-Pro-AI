import { KeyboardEvent } from 'react';
import { Slider as SliderPrimitive } from 'radix-ui';

interface Props<T extends number | [number, number]> {
    /** What it sets. With two handles, one name for each. */
    label: T extends number ? string : [string, string];
    value: T;
    min: number;
    max: number;
    step?: number;
    onChange: (value: T) => void;
    /** Once, when a handle is let go or a key moved it. For work that is too heavy for every step. */
    onCommit?: (value: T) => void;
    /** What a screen reader says for a value. */
    format?: (value: number) => string;
    disabled?: boolean;
}

/** One handle or two. */
export const Slider = <T extends number | [number, number]>({ label, value, min, max, step = 1, onChange, onCommit, format, disabled }: Props<T>) => {
    const values: number[] = Array.isArray(value) ? value : [value as number];
    const give = (next: number[]) => (Array.isArray(value) ? next : next[0]) as T;

    // Radix moves the first handle on Home and the last one on End, whichever has the focus
    const toEnd = (handle: number, event: KeyboardEvent) => {
        const end = { Home: handle === 0 ? min : values[0], End: handle === values.length - 1 ? max : values[1] }[event.key];
        if (end === undefined || disabled) return;
        event.preventDefault();
        const next = give(values.map((item, i) => (i === handle ? end : item)));
        onChange(next);
        onCommit?.(next);
    };

    return (
        <SliderPrimitive.Root
            value={values} min={min} max={max} step={step} disabled={disabled}
            onValueChange={next => onChange(give(next))} onValueCommit={next => onCommit?.(give(next))}
            className="relative flex h-6 w-full cursor-pointer touch-none select-none items-center data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50"
        >
            <SliderPrimitive.Track className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-foreground/15">
                <SliderPrimitive.Range className="absolute h-full bg-primary-mark" />
            </SliderPrimitive.Track>
            {values.map((item, handle) => (
                <SliderPrimitive.Thumb
                    key={handle} aria-label={Array.isArray(label) ? label[handle] : label} aria-valuetext={format?.(item)} onKeyDown={event => toEnd(handle, event)}
                    className="relative block h-[18px] w-[18px] rounded-full border-2 border-primary bg-card transition-transform after:absolute after:-inset-3 after:content-[''] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card active:scale-110 active:cursor-grabbing"
                />
            ))}
        </SliderPrimitive.Root>
    );
};
