const flushers = new Set<() => Promise<void>>();

export const registerFlush = (flush: () => Promise<void>) => {
    flushers.add(flush);
    return () => {
        flushers.delete(flush);
    };
};

/** Writes everything that is still waiting, for example before signing out. */
export const flushPendingSaves = async () => {
    await Promise.allSettled([...flushers].map(flush => flush()));
};
