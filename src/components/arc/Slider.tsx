import { KeyboardEvent, PointerEvent, useRef, useState } from 'react';
import { cn } from '../ui/utils';
import { clamp, closestHandle, moveHandle, SliderValue, toStep } from '../../utils/slider';

interface Props<T extends SliderValue> {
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

/** From Arc's slider, MIT, see LICENSE. One handle or two. A press on the line sends the nearest handle there, then it follows the finger. */
export const Slider = <T extends SliderValue>({ label, value, min, max, step = 1, onChange, onCommit, format, disabled }: Props<T>) => {
    const line = useRef<HTMLDivElement>(null);
    const values: number[] = Array.isArray(value) ? value : [value as number];
    const latest = useRef(values);
    latest.current = values;
    /** The handle that moves, null while two handles lie on each other and the direction is not known. */
    const drag = useRef<{ handle: number | null; grab: number; start: number[] } | null>(null);
    const [isFollowing, setIsFollowing] = useState(false);

    const give = (next: number[]) => (Array.isArray(value) ? next : next[0]) as T;
    const percent = (item: number) => (clamp((item - min) / (max - min || 1), 0, 1) * 100);
    const set = (handle: number, wanted: number) => {
        const next = moveHandle(latest.current, handle, toStep(wanted, min, max, step), min, max);
        if (next[handle] === latest.current[handle]) return;
        latest.current = next;
        onChange(give(next));
    };
    const valueAt = (event: PointerEvent) => {
        const { left, width } = line.current!.getBoundingClientRect();
        return min + ((event.clientX - left) / (width || 1)) * (max - min);
    };

    const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
        if (disabled || event.button !== 0 || !event.isPrimary) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        const at = valueAt(event);
        const grabbed = (event.target as HTMLElement).closest<HTMLElement>('[role=slider]');
        const handle = grabbed ? Number(grabbed.dataset.handle) : closestHandle(latest.current, at);
        const isStacked = grabbed && latest.current.length > 1 && latest.current[0] === latest.current[1];
        drag.current = { handle: isStacked ? null : handle, grab: grabbed ? at - latest.current[handle] : 0, start: latest.current };
        if (!grabbed) set(handle, at);
        line.current!.querySelectorAll<HTMLElement>('[role=slider]')[handle].focus({ preventScroll: true });
    };
    const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
        const state = drag.current;
        if (!state) return;
        const wanted = valueAt(event) - state.grab;
        if (state.handle === null) {
            if (toStep(wanted, min, max, step) === latest.current[0]) return;
            state.handle = wanted < latest.current[0] ? 0 : 1;
        }
        setIsFollowing(true);
        set(state.handle, wanted);
    };
    const onPointerUp = () => {
        const state = drag.current;
        drag.current = null;
        setIsFollowing(false);
        if (state && state.start.some((item, i) => item !== latest.current[i])) onCommit?.(give(latest.current));
    };
    // The finger was scrolling the page, so it did not mean the slider
    const onPointerCancel = () => {
        const state = drag.current;
        drag.current = null;
        setIsFollowing(false);
        if (state) onChange(give(state.start));
    };

    const onKeyDown = (handle: number, event: KeyboardEvent) => {
        if (disabled) return;
        const now = latest.current[handle];
        const large = Math.max(step, (max - min) / 10);
        const small = event.shiftKey ? large : step;
        const wanted = { ArrowRight: now + small, ArrowUp: now + small, ArrowLeft: now - small, ArrowDown: now - small, PageUp: now + large, PageDown: now - large, Home: min, End: max }[event.key];
        if (wanted === undefined) return;
        event.preventDefault();
        set(handle, wanted);
        if (latest.current[handle] !== now) onCommit?.(give(latest.current));
    };

    const from = values.length > 1 ? percent(values[0]) : 0;
    const glide = !isFollowing && 'duration-150 ease-out motion-reduce:transition-none';
    return (
        <div
            className={cn('relative flex h-6 touch-pan-y select-none items-center', disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer')}
            onMouseDown={event => event.preventDefault()} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel}
        >
            <div ref={line} className="relative h-1.5 w-full rounded-full bg-foreground/15">
                <div className={cn('absolute inset-y-0 rounded-full bg-primary-mark', glide && 'transition-[left,right]', glide)} style={{ left: `${from}%`, right: `${100 - percent(values[values.length - 1])}%` }} />
                {values.map((item, handle) => (
                    <div
                        key={handle} role="slider" data-handle={handle} tabIndex={disabled ? -1 : 0}
                        aria-label={Array.isArray(label) ? label[handle] : label} aria-disabled={disabled || undefined}
                        aria-valuemin={handle === 1 ? values[0] : min} aria-valuemax={handle === 0 && values.length > 1 ? values[1] : max} aria-valuenow={item} aria-valuetext={format?.(item)}
                        onKeyDown={event => onKeyDown(handle, event)}
                        className={cn(
                            'absolute top-1/2 h-[18px] w-[18px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-primary bg-card after:absolute after:-inset-3 after:content-[""]',
                            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card',
                            !disabled && 'cursor-grab active:scale-110 active:cursor-grabbing', glide ? 'transition-[left,transform]' : 'transition-transform', glide,
                        )}
                        style={{ left: `${percent(item)}%` }}
                    />
                ))}
            </div>
        </div>
    );
};
