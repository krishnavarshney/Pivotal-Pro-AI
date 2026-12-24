import { FC, ReactNode } from 'react';
import { cn } from '../ui/utils';

/** A titled block on a settings or admin page. */
export const Section: FC<{ title: string; description?: string; action?: ReactNode; className?: string; children: ReactNode }> = ({ title, description, action, className, children }) => (
    <section className={cn('bg-card rounded-xl border border-border', className)}>
        <header className="p-6 flex items-start justify-between gap-4">
            <div>
                <h3 className="text-lg font-semibold text-foreground">{title}</h3>
                {description && <p className="text-muted-foreground mt-1 text-sm">{description}</p>}
            </div>
            {action}
        </header>
        <div className="p-6 border-t border-border">{children}</div>
    </section>
);
