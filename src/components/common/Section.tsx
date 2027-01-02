import { FC, ReactNode } from 'react';
import { Card } from '../ui/Card';

/** A titled block on a settings or admin page. */
export const Section: FC<{ title: string; description?: string; action?: ReactNode; className?: string; children: ReactNode }> = ({ title, description, action, className, children }) => (
    <Card className={className}>
        <header className="flex items-start p-6 pb-0 justify-between gap-4">
            <div>
                <h2 className="font-display text-lg font-bold text-foreground">{title}</h2>
                {description && <p className="text-muted-foreground mt-1 text-sm">{description}</p>}
            </div>
            {action}
        </header>
        <div className="p-6 pt-5">{children}</div>
    </Card>
);
