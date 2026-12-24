const flushers = new Set<() => Promise<boolean>>();

export const registerFlush = (flush: () => Promise<boolean>) => {
    flushers.add(flush);
    return () => {
        flushers.delete(flush);
    };
};

/** Writes everything that is still waiting, for example before signing out. False when something could not be saved. */
export const flushPendingSaves = async (): Promise<boolean> => (await Promise.all([...flushers].map(flush => flush()))).every(Boolean);
