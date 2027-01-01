import { ComponentProps, FC } from 'react';
import { Tabs as TabsPrimitive } from 'radix-ui';
import { cn } from './utils';

/** Panels of one thing, of which one shows. */
export const Tabs = TabsPrimitive.Root;

export const TabsList: FC<ComponentProps<typeof TabsPrimitive.List>> = ({ className, ...props }) => <TabsPrimitive.List className={cn('flex flex-shrink-0 border-b border-border', className)} {...props} />;

export const TabsTrigger: FC<ComponentProps<typeof TabsPrimitive.Trigger>> = ({ className, ...props }) => (
    <TabsPrimitive.Trigger
        className={cn('-mb-px flex h-11 flex-1 items-center justify-center gap-2 border-b-2 border-transparent px-3 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground data-[state=active]:border-primary data-[state=active]:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring', className)}
        {...props}
    />
);

export const TabsContent: FC<ComponentProps<typeof TabsPrimitive.Content>> = ({ className, ...props }) => <TabsPrimitive.Content className={cn('data-[state=inactive]:hidden focus-visible:outline-none', className)} {...props} />;
