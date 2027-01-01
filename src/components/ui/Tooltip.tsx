import { FC, ReactElement, ReactNode } from 'react';
import { Tooltip as TooltipPrimitive } from 'radix-ui';
import { cn, popupMotion } from './utils';

/** The name of a button that shows only an icon. Wraps the button itself, so a screen reader hears it too. */
export const Tooltip: FC<{ content: ReactNode; children: ReactElement; placement?: 'top' | 'bottom' | 'left' | 'right' }> = ({ content, children, placement = 'bottom' }) => (
    <TooltipPrimitive.Provider delayDuration={200}>
        <TooltipPrimitive.Root>
            {/* A disabled button hears no mouse */}
            <TooltipPrimitive.Trigger asChild>{(children.props as { disabled?: boolean }).disabled ? <span className="inline-flex">{children}</span> : children}</TooltipPrimitive.Trigger>
            <TooltipPrimitive.Portal>
                <TooltipPrimitive.Content side={placement} sideOffset={8} collisionPadding={10} className={cn('z-50 rounded-lg border border-border bg-popover px-3 py-1.5 text-sm font-semibold text-popover-foreground shadow-lg origin-[--radix-tooltip-content-transform-origin]', popupMotion)}>
                    {content}
                </TooltipPrimitive.Content>
            </TooltipPrimitive.Portal>
        </TooltipPrimitive.Root>
    </TooltipPrimitive.Provider>
);
