import { FC, ReactNode } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from './utils';

export const badgeVariants = cva('inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold', {
    variants: { variant: {
        default: "border-transparent bg-primary text-primary-foreground",
        secondary: "border-transparent bg-secondary text-secondary-foreground",
        destructive: "border-transparent bg-destructive text-destructive-foreground",
        outline: "text-foreground",
        dimension: "border-transparent bg-secondary text-secondary-foreground",
        measure: "border-transparent bg-sky-100 text-sky-900 dark:bg-sky-900/50 dark:text-sky-100",
        datetime: "border-transparent bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-100",
    } },
    defaultVariants: { variant: 'default' },
});

export const Badge: FC<{ children: ReactNode; className?: string } & VariantProps<typeof badgeVariants>> = ({ children, className, variant }) => <div className={cn(badgeVariants({ variant }), className)}>{children}</div>;
