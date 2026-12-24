import { useCallback, useEffect, useRef } from 'react';
import { notificationService } from '../services/notificationService';
import { registerFlush } from '../services/pendingSaves';

const SAVE_DELAY = 800;
const RETRY_DELAY = 10_000;

/**
 * Saves `value` shortly after it stops changing, one save at a time, and retries after a failure.
 * Nothing is saved while `key` is null. A new key means `value` was just loaded.
 */
export const useAutosave = <T>(value: T, key: string | null, save: (value: T) => Promise<unknown>) => {
    const state = useRef({ key: null as string | null, latest: value, saved: value, running: null as Promise<void> | null, timer: 0, failed: false, save });
    state.current.save = save;

    const flush = useCallback(async (): Promise<boolean> => {
        const s = state.current;
        window.clearTimeout(s.timer);
        if (s.running) await s.running;
        if (s.key === null || s.saved === s.latest) return true;

        const target = s.latest;
        s.running = s.save(target).then(
            () => {
                s.saved = target;
                s.failed = false;
            },
            error => {
                console.error('Saving failed:', error);
                if (!s.failed) notificationService.error('Your last changes are not saved yet. Trying again soon.', { description: (error as Error).message });
                s.failed = true;
            },
        );
        await s.running;
        s.running = null;
        if (s.saved !== s.latest) s.timer = window.setTimeout(flush, s.failed ? RETRY_DELAY : SAVE_DELAY);
        return s.saved === s.latest;
    }, []);

    useEffect(() => {
        const s = state.current;
        s.latest = value;
        if (s.key !== key) {
            window.clearTimeout(s.timer);
            s.key = key;
            s.saved = value;
        } else if (key !== null && value !== s.saved) {
            window.clearTimeout(s.timer);
            s.timer = window.setTimeout(flush, SAVE_DELAY);
        }
    }, [value, key, flush]);

    useEffect(() => {
        const unregister = registerFlush(flush);
        const onHide = () => {
            if (document.visibilityState === 'hidden') void flush();
        };
        // The browser asks before the tab closes while the server refuses the changes, for example when storage is full
        const onLeave = (event: BeforeUnloadEvent) => {
            const { failed, saved, latest } = state.current;
            if (failed && saved !== latest) event.preventDefault();
        };
        document.addEventListener('visibilitychange', onHide);
        window.addEventListener('beforeunload', onLeave);
        return () => {
            unregister();
            document.removeEventListener('visibilitychange', onHide);
            window.removeEventListener('beforeunload', onLeave);
            window.clearTimeout(state.current.timer);
        };
    }, [flush]);
};
