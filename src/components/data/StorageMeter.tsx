import { FC, useEffect, useState } from 'react';
import { api } from '../../services/http';
import { cn } from '../ui/utils';
import { Card } from '../ui/Card';

interface Usage { limit: number; parts: Record<'data' | 'pages' | 'stories' | 'settings', number> }

const PARTS = [
    { id: 'data', label: 'Data', color: 'var(--primary-text)' },
    { id: 'pages', label: 'Pages', color: 'color-mix(in oklab, var(--primary-text) 50%, var(--card))' },
    { id: 'stories', label: 'Stories', color: 'color-mix(in oklab, var(--foreground) 60%, var(--card))' },
    { id: 'settings', label: 'Settings', color: 'color-mix(in oklab, var(--foreground) 30%, var(--card))' },
] as const;
const ALMOST = 0.8;

const inMb = (bytes: number) => bytes / 1024 ** 2;
const format = (bytes: number) => (bytes > 0 && inMb(bytes) < 0.1 ? 'under 0.1 MB' : `${inMb(bytes).toLocaleString(undefined, { maximumFractionDigits: 1 })} MB`);

/** After the idea of Arc's usage meter. `version` changes when something was added or removed, and asks the server again. */
export const StorageMeter: FC<{ version: unknown }> = ({ version }) => {
    const [usage, setUsage] = useState<Usage | null>(null);
    useEffect(() => {
        let isCurrent = true;
        // Without an answer there is no meter. A guess would be worse than nothing.
        api<Usage>('/storage').then(next => { if (isCurrent) setUsage(next); }, () => { if (isCurrent) setUsage(null); });
        return () => { isCurrent = false; };
    }, [version]);
    if (!usage) return null;

    const used = Object.values(usage.parts).reduce((sum, bytes) => sum + bytes, 0);
    const share = used / usage.limit;
    // Past the limit the bar is full, and the parts keep their proportions
    const scale = 100 / Math.max(used, usage.limit);
    const text = `${format(used)} of ${format(usage.limit)} used`;
    const isTight = share >= ALMOST;
    return (
        <Card role="region" aria-label="Storage" className="p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                <h3 className="font-medium">Storage</h3>
                <p className={cn('text-sm tabular-nums', isTight ? 'font-medium text-destructive' : 'text-muted-foreground')}>{text}</p>
            </div>
            <div role="meter" aria-label="Storage" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round(share * 100))} aria-valuetext={text} className="mt-3 flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-secondary">
                {PARTS.map(({ id, color }) => usage.parts[id] > 0 && <span key={id} style={{ width: `${usage.parts[id] * scale}%`, backgroundColor: color }} className="transition-[width] duration-300 ease-out" />)}
            </div>
            <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
                {PARTS.map(({ id, label, color }) => usage.parts[id] > 0 && (
                    <li key={id} className="flex items-center gap-1.5"><span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />{label} {format(usage.parts[id])}</li>
                ))}
            </ul>
            {isTight && <p className="mt-3 text-sm">{share >= 1 ? 'It is full, so nothing larger can be saved.' : 'It is almost full.'} Delete a source you no longer need, or leave out columns the next time you add a file.</p>}
        </Card>
    );
};
