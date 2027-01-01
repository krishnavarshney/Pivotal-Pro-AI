import { ComponentProps, FC } from 'react';
import { Toggle as TogglePrimitive } from 'radix-ui';
import { cn } from './utils';

/** A button that stays on, for a choice that shows all its options. */
export const Toggle: FC<ComponentProps<typeof TogglePrimitive.Root>> = ({ className, ...props }) => (
    <TogglePrimitive.Root
        className={cn('whitespace-nowrap rounded-md px-3 py-1.5 text-left text-sm transition-colors hover:bg-accent data-[state=on]:bg-primary data-[state=on]:text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 no-hover:min-h-10', className)}
        {...props}
    />
);
