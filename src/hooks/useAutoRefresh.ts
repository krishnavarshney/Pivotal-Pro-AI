import { useEffect, useRef } from 'react';
import { DataSource } from '../utils/types';
import { hasOpenLayer } from './useLayer';

const CHECK_MS = 60_000;

/** Fetches connected addresses again once their rows are older than their owner allows. Only while the app is open and in view, and never under an open dialog. */
export const useAutoRefresh = (sources: Map<string, DataSource>, isPaused: boolean, refresh: (source: DataSource) => Promise<void>) => {
    const latest = useRef({ sources, isPaused, refresh });
    latest.current = { sources, isPaused, refresh };
    /** An address that fails waits its full time as well, instead of being asked every minute. */
    const lastTry = useRef(new Map<string, number>());
    const isBusy = useRef(false);

    useEffect(() => {
        const check = async () => {
            if (isBusy.current) return;
            isBusy.current = true;
            for (const { id } of [...latest.current.sources.values()]) {
                const { sources: now, isPaused: isWaiting, refresh: run } = latest.current;
                if (isWaiting || document.hidden || hasOpenLayer()) break;
                const source = now.get(id);
                const minutes = source?.connectionDetails?.refreshMinutes;
                if (!source || source.type !== 'api' || !minutes) continue;
                const last = Math.max(Date.parse(source.lastSync ?? '') || 0, lastTry.current.get(id) ?? 0);
                if (Date.now() - last < minutes * 60_000) continue;
                lastTry.current.set(id, Date.now());
                await run(source);
            }
            isBusy.current = false;
        };
        const onCheck = () => void check();
        const timer = setInterval(onCheck, CHECK_MS);
        // The first look, once the sources are there
        const start = setTimeout(onCheck, 1500);
        document.addEventListener('visibilitychange', onCheck);
        return () => {
            clearInterval(timer);
            clearTimeout(start);
            document.removeEventListener('visibilitychange', onCheck);
        };
    }, [sources.size]);
};
