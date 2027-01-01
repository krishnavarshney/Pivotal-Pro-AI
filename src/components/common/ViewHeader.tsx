import { FC, ReactNode } from 'react';
import { SidebarTrigger } from '../ui/sidebar';

/** The bar at the top of a screen: its name on the left, what can be done on the right. */
export const ViewHeader: FC<{ title: string; children?: ReactNode }> = ({ title, children }) => (
    <header className="z-10 flex min-h-16 flex-shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border bg-background px-4 py-2 sm:px-6">
        <div className="flex min-w-0 items-center gap-2">
            <SidebarTrigger />
            <h1 className="truncate font-display text-xl font-bold text-foreground">{title}</h1>
        </div>
        {children && <div className="flex items-center gap-2">{children}</div>}
    </header>
);
