import { useEffect, useState } from 'react';

/** Like useState, but remembered on this device. For looks and habits only: real data belongs on the server. */
export const usePreference = <T>(key: string, initial: T) => {
    const [value, setValue] = useState<T>(() => {
        try {
            const stored = localStorage.getItem(key);
            return stored ? JSON.parse(stored) : initial;
        } catch {
            return initial;
        }
    });
    useEffect(() => {
        try {
            localStorage.setItem(key, JSON.stringify(value));
        } catch {
            // Storage is full or blocked. The app works without it.
        }
    }, [key, value]);
    return [value, setValue] as const;
};
