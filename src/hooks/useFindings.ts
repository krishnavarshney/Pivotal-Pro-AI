import { useEffect, useMemo, useState } from 'react';
import { Findings, inspect } from '../utils/findings';
import { DataSource } from '../utils/types';

/**
 * Up to here the checks take under half a second. Above it they would freeze the page for seconds,
 * so a worker does them. Smaller files stay here, because copying the rows to a worker takes time too.
 */
const MANY_ROWS = 100_000;
/** Coming back to a source does not check it again. */
const known = new WeakMap<DataSource, Findings>();

/** Null while a large source is being checked. */
export const useFindings = (source: DataSource): Findings | null => {
    const isLarge = source.data.length > MANY_ROWS;
    const direct = useMemo(() => (isLarge ? null : inspect(source)), [source, isLarge]);
    const [found, setFound] = useState<{ source: DataSource; findings: Findings } | null>(null);

    useEffect(() => {
        if (!isLarge || known.has(source)) return;
        const worker = new Worker(new URL('../utils/findings.worker.ts', import.meta.url), { type: 'module' });
        const show = (findings: Findings) => {
            known.set(source, findings);
            setFound({ source, findings });
        };
        worker.onmessage = ({ data }: MessageEvent<Findings>) => show(data);
        // Slow is better than a summary that never comes
        worker.onerror = () => show(inspect(source));
        worker.postMessage(source);
        return () => worker.terminate();
    }, [source, isLarge]);

    return direct ?? known.get(source) ?? (found?.source === source ? found.findings : null);
};
