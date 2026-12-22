import { useCallback, useEffect, useState } from 'react';
import { useStableCallback } from './useStableCallback';

/** Loads something when the component appears or a dependency changes. Answers that arrive late are dropped. */
export const useLoad = <T>(load: () => Promise<T>, dependencies: unknown[] = []) => {
    const [state, setState] = useState<{ data?: T; error?: string }>({});
    const [version, setVersion] = useState(0);
    const run = useStableCallback(load);
    useEffect(() => {
        let isCurrent = true;
        run().then(data => isCurrent && setState({ data }), (e: Error) => isCurrent && setState(previous => ({ ...previous, error: e.message })));
        return () => { isCurrent = false; };
    }, [version, ...dependencies]);
    return { ...state, reload: useCallback(() => setVersion(v => v + 1), []) };
};
