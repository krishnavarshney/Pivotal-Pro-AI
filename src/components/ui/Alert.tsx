import { FC, ReactNode } from 'react';
import { CircleAlert } from 'lucide-react';
import { cn } from './utils';

/** What went wrong, next to where it did. Read out at once. */
export const Alert: FC<{ children: ReactNode; className?: string }> = ({ children, className }) => (
    <div role="alert" className={cn('flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-sm text-foreground', className)}>
        <CircleAlert size={16} aria-hidden className="mt-0.5 flex-shrink-0 text-destructive" />
        <div className="min-w-0 break-words">{children}</div>
    </div>
);
