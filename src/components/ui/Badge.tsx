import { FC, ReactNode } from 'react';
import { cn } from './utils';

const badgeVariants = {
    variant: {
        default: "border-transparent bg-primary text-primary-foreground hover:bg-primary/80",
        secondary: "border-transparent bg-secondary text-secondary-foreground hover:bg-secondary/80",
        destructive: "border-transparent bg-destructive text-destructive-foreground hover:bg-destructive/80",
        outline: "text-foreground",
        dimension: "border-transparent bg-secondary text-secondary-foreground",
        measure: "border-transparent bg-sky-100 text-sky-900 dark:bg-sky-900/50 dark:text-sky-100",
        datetime: "border-transparent bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-100",
    }
};

export const Badge: FC<{ children: ReactNode; className?: string; variant?: keyof typeof badgeVariants.variant; }> = ({ children, className, variant = 'default' }) => {
    return <div className={cn("inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2", badgeVariants.variant[variant], className)}>{children}</div>;
};
