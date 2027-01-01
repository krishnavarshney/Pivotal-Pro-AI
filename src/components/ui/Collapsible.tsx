import { FC, ReactNode } from 'react';
import { Collapsible as CollapsiblePrimitive } from 'radix-ui';
import { ChevronRight } from 'lucide-react';
import { cn } from './utils';

/** A line that opens what is below it. */
export const Collapsible: FC<{ title: ReactNode; children: ReactNode; isOpen?: boolean; onOpenChange?: (isOpen: boolean) => void; className?: string; titleClassName?: string }> = ({ title, children, isOpen, onOpenChange, className, titleClassName }) => (
    <CollapsiblePrimitive.Root open={isOpen} onOpenChange={onOpenChange} className={cn('border-t border-border', className)}>
        <CollapsiblePrimitive.Trigger className={cn('group flex w-full items-center gap-2 py-3 text-left text-sm font-semibold', titleClassName)}>
            <ChevronRight aria-hidden size={16} className="flex-shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-90" />{title}
        </CollapsiblePrimitive.Trigger>
        <CollapsiblePrimitive.Content className="overflow-hidden data-[state=open]:animate-collapsible-down data-[state=closed]:animate-collapsible-up">{children}</CollapsiblePrimitive.Content>
    </CollapsiblePrimitive.Root>
);
