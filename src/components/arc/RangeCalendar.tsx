import { FC, KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { addDays, addMonths, countDays, formatDay, formatRange, monthsBetween, rangePresets, weeksOf } from '../../utils/days';
import { Button } from '../ui/Button';
import { cn, inputClasses } from '../ui/utils';
import './arc.css';
import styles from './RangeCalendar.module.css';

interface Props {
    /** The first and the last day in the data. */
    extent: [string, string];
    /** Null is everything. An empty side has no limit. */
    value: [string | null, string | null] | null;
    onChange: (value: [string, string] | null) => void;
}

// The first week of 2024 starts on a Monday
const WEEKDAYS = Array.from({ length: 7 }, (_, i) => `2024-01-0${i + 1}`);
const COLUMN = 100 / 7;

/** One month with presets. Two clicks make a range, and the second one applies it. */
export const RangeCalendar: FC<Props> = ({ extent: [first, last], value, onChange }) => {
    const within = (day: string) => (day < first ? first : day > last ? last : day);
    const [from, to] = [value?.[0] || first, value?.[1] || last];
    const [month, setMonth] = useState(() => within(to).slice(0, 7));
    const [start, setStart] = useState<string | null>(null);
    const [over, setOver] = useState<string | null>(null);
    const [active, setActive] = useState(() => within(to));
    const grid = useRef<HTMLDivElement>(null);
    const mustFocus = useRef(false);
    const months = useMemo(() => monthsBetween(first, last), [first, last]);
    const presets = useMemo(() => rangePresets(first, last), [first, last]);
    const weeks = useMemo(() => weeksOf(month), [month]);

    useEffect(() => {
        if (mustFocus.current) grid.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus({ preventScroll: true });
        mustFocus.current = false;
    }, [active]);

    const show = (next: string) => {
        const day = within(next);
        setMonth(day.slice(0, 7));
        setActive(day);
    };
    // A range that was typed or came from elsewhere
    useEffect(() => show(to), [to]);
    const apply = (range: [string, string] | null) => {
        setStart(null);
        setOver(null);
        onChange(range);
    };
    const pick = (day: string) => {
        setActive(day);
        if (start === null) {
            setStart(day);
            setOver(day);
        } else apply(day < start ? [day, start] : [start, day]);
    };
    const handleKey = (event: KeyboardEvent, day: string) => {
        const weekday = weeks.find(week => week.includes(day))!.indexOf(day);
        const targets: Record<string, () => string> = {
            ArrowLeft: () => addDays(day, -1), ArrowRight: () => addDays(day, 1), ArrowUp: () => addDays(day, -7), ArrowDown: () => addDays(day, 7),
            PageUp: () => addMonths(day, -1), PageDown: () => addMonths(day, 1), Home: () => addDays(day, -weekday), End: () => addDays(day, 6 - weekday),
        };
        const target = targets[event.key]?.();
        if (!target) return;
        event.preventDefault();
        if (within(target) === active) return;
        mustFocus.current = true;
        show(target);
        if (start) setOver(within(target));
    };

    const [low, high] = start ? [start, over ?? start].sort() : [from, to];
    // The day that Tab reaches must be one that is on screen
    const reachable = active.startsWith(month) ? active : within(`${month}-01`);
    const step = (count: number) => show(`${months[months.indexOf(month) + count]}-01`);
    const isOn = (range: { from: string; to: string }) => !start && value !== null && from === range.from && to === range.to;

    return (
        // Side by side by its own width: a filter dialog is narrow in a wide window
        <div className="arc [container-type:inline-size]"><div className="flex flex-col gap-3 [@container(min-width:400px)]:flex-row">
            <div role="group" aria-label="Ranges" className="flex flex-wrap gap-1 [@container(min-width:400px)]:w-32 [@container(min-width:400px)]:flex-shrink-0 [@container(min-width:400px)]:flex-col">
                {[{ label: 'All dates', isActive: !start && value === null, choose: () => apply(null) }, ...presets.map(preset => ({ label: preset.label, isActive: isOn(preset), choose: () => apply([preset.from, preset.to]) }))].map(({ label, isActive, choose }) => (
                    <button key={label} type="button" aria-pressed={isActive} onClick={choose} className={cn('whitespace-nowrap rounded-md px-3 py-1.5 text-left text-sm hover:bg-accent', isActive && 'bg-primary text-primary-foreground hover:bg-primary')}>{label}</button>
                ))}
            </div>
            <div className="mx-auto">
                <div className="mb-2 flex items-center gap-1">
                    <Button type="button" variant="ghost" size="icon" className="h-9 w-9" aria-label="Month before" disabled={month === months[0]} onClick={() => step(-1)}><ChevronLeft size={16} /></Button>
                    <select aria-label="Month" value={month} onChange={event => show(`${event.target.value}-01`)} className={cn(inputClasses, 'h-9 flex-1 py-1')}>
                        {months.map(name => <option key={name} value={name}>{formatDay(`${name}-01`, { month: 'long', year: 'numeric' })}</option>)}
                    </select>
                    <Button type="button" variant="ghost" size="icon" className="h-9 w-9" aria-label="Month after" disabled={month === months[months.length - 1]} onClick={() => step(1)}><ChevronRight size={16} /></Button>
                </div>
                <div ref={grid} role="grid" aria-label={formatDay(`${month}-01`, { month: 'long', year: 'numeric' })} className={styles.weeks} onPointerLeave={() => { if (start) setOver(start); }}>
                    <div role="row" className={cn(styles.weekdays, 'py-1 text-center text-xs text-muted-foreground')}>
                        {WEEKDAYS.map(day => <span key={day} role="columnheader" aria-label={formatDay(day, { weekday: 'long' })}>{formatDay(day, { weekday: 'short' })}</span>)}
                    </div>
                    {weeks.map((week, i) => {
                        const inside = week.map(day => day !== null && day >= low && day <= high);
                        const [left, count] = [Math.max(0, inside.indexOf(true)), inside.filter(Boolean).length];
                        return (
                            <div key={i} role="row" className={styles.week}>
                                <span aria-hidden="true" className={styles.bar} style={{ left: `${left * COLUMN}%`, width: `${count * COLUMN}%`, opacity: count ? 1 : 0 }} />
                                {week.map((day, column) => (day === null ? <span key={column} role="gridcell" /> : (
                                    <button
                                        key={day} type="button" role="gridcell" aria-selected={inside[column]} aria-label={formatDay(day, { dateStyle: 'full' })}
                                        data-edge={day === low || day === high} tabIndex={day === reachable ? 0 : -1} data-autofocus={day === reachable || undefined} disabled={day < first || day > last}
                                        onClick={() => pick(day)} onPointerEnter={() => { if (start) setOver(day); }} onKeyDown={event => handleKey(event, day)}
                                        className={cn(styles.day, 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring')}
                                    ><span>{Number(day.slice(8))}</span></button>
                                )))}
                            </div>
                        );
                    })}
                </div>
                <p role="status" className="mt-2 min-h-5 max-w-[252px] text-xs text-muted-foreground">
                    {start ? `From ${formatDay(start)}. Now the last day.` : `${formatRange(from, to)}, ${countDays(from, to).toLocaleString()} ${from === to ? 'day' : 'days'}`}
                </p>
            </div>
        </div></div>
    );
};
