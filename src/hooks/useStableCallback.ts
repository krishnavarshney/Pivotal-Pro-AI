import { useCallback, useLayoutEffect, useRef } from 'react';

/** A function that never changes identity but always runs the latest version. Keeps memoized children from re-rendering. */
export const useStableCallback = <A extends unknown[], R>(callback: (...args: A) => R): ((...args: A) => R) => {
    const latest = useRef(callback);
    useLayoutEffect(() => {
        latest.current = callback;
    });
    return useCallback((...args: A) => latest.current(...args), []);
};
