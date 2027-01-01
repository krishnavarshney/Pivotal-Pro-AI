import { FC, ReactNode } from 'react';

const isApple = /Mac|iPhone|iPad/.test(navigator.platform);
/** The key that goes with K on this computer. */
export const MOD_KEY = isApple ? '⌘' : 'Ctrl';

export const Kbd: FC<{ children: ReactNode }> = ({ children }) => (
    <kbd className="pointer-events-none inline-flex h-5 select-none items-center gap-1 rounded border border-border bg-muted px-1.5 font-sans text-xs text-muted-foreground">{children}</kbd>
);
