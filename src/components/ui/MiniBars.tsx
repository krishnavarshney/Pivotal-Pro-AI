import { FC, useState } from 'react';
import { cn } from './utils';

export interface MiniBar { name: string; value: number }

/** A few columns, without a chart library. The line below shows the ends and the highest, or the column under the pointer. */
export const MiniBars: FC<{ bars: MiniBar[]; label: string; ends?: [string, string]; unit?: string; isBare?: boolean; className?: string }> = ({ bars, label, ends, unit, isBare, className }) => {
    const [pointed, setPointed] = useState(-1);
    if (bars.length === 0) return null;
    const highest = bars.reduce((most, bar) => (bar.value > most.value ? bar : most));
    const [first, last] = ends ?? [bars[0].name, bars[bars.length - 1].name];
    const shown = bars[pointed];

    const columns = (
        <div className="flex flex-1 min-h-0" onPointerLeave={() => setPointed(-1)}>
            {bars.map((bar, index) => (
                <div key={index} onPointerEnter={() => setPointed(index)} className={cn('flex flex-1 items-end px-px', !isBare && index === pointed && 'bg-accent')}>
                    <div className="w-full rounded-t-sm bg-primary-mark" style={{ height: `${(bar.value / (highest.value || 1)) * 100}%`, minHeight: bar.value > 0 ? 2 : 0 }} />
                </div>
            ))}
        </div>
    );
    // Inside a button that has its own name
    if (isBare) return <div aria-hidden className={cn('flex flex-col', className)}>{columns}</div>;
    return (
        <div role="img" aria-label={`${label}, from ${first} to ${last}. Highest: ${highest.value.toLocaleString()} at ${highest.name}.`} className={cn('flex flex-col', className)}>
            {columns}
            <p className="flex justify-between gap-2 border-t border-border pt-1 text-xs tabular-nums text-muted-foreground">
                {shown
                    ? <><span className="truncate">{shown.name}</span><span className="font-semibold text-foreground">{shown.value.toLocaleString()} {unit}</span></>
                    : <><span className="truncate">{first}</span><span className="whitespace-nowrap">{unit ? 'Up to' : 'Highest'} {highest.value.toLocaleString()} {unit}</span><span className="truncate">{last}</span></>}
            </p>
        </div>
    );
};

/** Names with a bar and the number, the largest first. */
export const MiniBarList: FC<{ bars: MiniBar[]; label: string }> = ({ bars, label }) => {
    const highest = Math.max(1, ...bars.map(bar => bar.value));
    return (
        <ul aria-label={label} className="space-y-1.5 text-xs">
            {bars.map(({ name, value }) => (
                <li key={name} className="grid grid-cols-[6rem_1fr_auto] items-center gap-2">
                    <span className="truncate text-muted-foreground" title={name}>{name}</span>
                    <span className="h-2.5 rounded-r-sm bg-primary-mark" style={{ width: `${(value / highest) * 100}%` }} />
                    <span className="tabular-nums font-medium">{value.toLocaleString()}</span>
                </li>
            ))}
        </ul>
    );
};
