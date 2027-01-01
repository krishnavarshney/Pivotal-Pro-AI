import { FC, useEffect, useMemo, useState } from 'react';
import { countDays, formatDay, formatRange, rangePresets } from '../../utils/days';
import { Calendar } from './Calendar';
import { Toggle } from './Toggle';

interface Props {
    /** The first and the last day in the data. */
    extent: [string, string];
    /** Null is everything. An empty side has no limit. */
    value: [string | null, string | null] | null;
    onChange: (value: [string, string] | null) => void;
}

// The calendar works with dates of this computer, the filters with text such as 2025-03-09. The parts stay the same, so no time zone moves a day.
const toDate = (day: string) => new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)));
const toDay = (date: Date) => [String(date.getFullYear()).padStart(4, '0'), date.getMonth() + 1, date.getDate()].map(part => String(part).padStart(2, '0')).join('-');

/** A date picker for a range, with presets. Two clicks make a range, and the second one applies it. */
export const DateRange: FC<Props> = ({ extent: [first, last], value, onChange }) => {
    const within = (day: string) => (day < first ? first : day > last ? last : day);
    const [from, to] = [value?.[0] || first, value?.[1] || last];
    const [month, setMonth] = useState(() => toDate(within(to)));
    const [start, setStart] = useState<string | null>(null);
    const [over, setOver] = useState<string | null>(null);
    const presets = useMemo(() => rangePresets(first, last), [first, last]);
    // A range that was typed or came from elsewhere
    useEffect(() => setMonth(toDate(within(to))), [to]);

    const apply = (range: [string, string] | null) => {
        setStart(null);
        setOver(null);
        onChange(range);
    };
    const pick = (day: string) => {
        if (start === null) {
            setStart(day);
            setOver(day);
        } else apply(day < start ? [day, start] : [start, day]);
    };
    const reach = (date: Date) => { if (start) setOver(toDay(date)); };
    const [low, high] = start ? [start, over ?? start].sort() : [from, to];
    const choices = [
        { label: 'All dates', isActive: !start && value === null, choose: () => apply(null) },
        ...presets.map(preset => ({ label: preset.label, isActive: !start && value !== null && from === preset.from && to === preset.to, choose: () => apply([preset.from, preset.to]) })),
    ];

    return (
        // Side by side by its own width: a filter dialog is narrow in a wide window
        <div className="[container-type:inline-size]"><div className="flex flex-col gap-3 [@container(min-width:400px)]:flex-row">
            <div role="group" aria-label="Ranges" className="flex flex-wrap gap-1 [@container(min-width:400px)]:w-32 [@container(min-width:400px)]:flex-shrink-0 [@container(min-width:400px)]:flex-col">
                {choices.map(({ label, isActive, choose }) => (
                    <Toggle key={label} pressed={isActive} onPressedChange={choose}>{label}</Toggle>
                ))}
            </div>
            <div className="mx-auto">
                <Calendar
                    mode="range" month={month} onMonthChange={setMonth} startMonth={toDate(first)} endMonth={toDate(last)} disabled={{ before: toDate(first), after: toDate(last) }}
                    selected={{ from: toDate(low), to: toDate(high) }} onSelect={(_range, day) => pick(toDay(day))} onDayMouseEnter={reach} onDayFocus={reach}
                    labels={{ labelPrevious: () => 'Previous month', labelNext: () => 'Next month', labelMonthDropdown: () => 'Month', labelYearDropdown: () => 'Year', labelDayButton: date => formatDay(toDay(date), { dateStyle: 'full' }) }}
                />
                <p role="status" className="mt-2 min-h-5 max-w-[252px] text-xs text-muted-foreground">
                    {start ? `From ${formatDay(start)}. Now the last day.` : `${formatRange(from, to)}, ${countDays(from, to).toLocaleString()} ${from === to ? 'day' : 'days'}`}
                </p>
            </div>
        </div></div>
    );
};
