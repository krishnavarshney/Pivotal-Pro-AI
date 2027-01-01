import { FC, ReactNode } from 'react';
import { cn } from '../ui/utils';

/** After Arc's empty state, MIT, see LICENSE. Says what is missing and what fills it. `isSmall` is for lists and menus. */
export const EmptyState: FC<{ icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode; isSmall?: boolean }> = ({ icon, title, children, action, isSmall }) => (
    <div className={cn('mx-auto flex w-full flex-col items-center text-center', isSmall ? 'px-4 py-6' : 'px-5 py-12')}>
        {icon && <div aria-hidden className="mb-3 text-primary">{icon}</div>}
        <h3 className={cn('text-balance font-medium text-foreground', isSmall ? 'text-sm' : 'text-base')}>{title}</h3>
        {children && <div className="mt-1 max-w-sm text-balance text-sm text-muted-foreground">{children}</div>}
        {action && <div className="mt-4 flex flex-wrap justify-center gap-3">{action}</div>}
    </div>
);
