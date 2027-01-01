import { FC, Fragment, ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { cn } from './utils';

/** The way from everything to what shows now. Each part goes back to it. */
export const Breadcrumb: FC<{ label: string; steps: { name: ReactNode; title?: string; onClick: () => void }[]; className?: string }> = ({ label, steps, className }) => (
    <nav aria-label={label} className={className}>
        <ol className="flex flex-wrap items-center gap-1 text-sm">
            {steps.map(({ name, title, onClick }, i) => (
                <Fragment key={i}>
                    {i > 0 && <li aria-hidden><ChevronRight size={14} className="text-muted-foreground" /></li>}
                    <li className="min-w-0">
                        <button type="button" title={title} aria-current={i === steps.length - 1 ? 'step' : undefined} onClick={onClick} className={cn('flex max-w-full items-center truncate rounded px-1.5 py-1 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring no-hover:min-h-10', i === steps.length - 1 ? 'font-medium text-foreground' : 'text-primary')}>{name}</button>
                    </li>
                </Fragment>
            ))}
        </ol>
    </nav>
);
