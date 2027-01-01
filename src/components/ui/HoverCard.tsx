import { FC, ReactNode, useState } from 'react';
import { HoverCard as HoverCardPrimitive } from 'radix-ui';
import { cn, popupMotion } from './utils';

/** Shows more about something while the mouse rests on it. A touch screen has no such thing, and Radix leaves it out there. */
export const HoverCard: FC<{ children: ReactNode; content: ReactNode; isDisabled?: boolean; className?: string }> = ({ children, content, isDisabled = false, className }) => {
    const [isOpen, setIsOpen] = useState(false);
    return (
        <HoverCardPrimitive.Root open={isOpen && !isDisabled} onOpenChange={setIsOpen} openDelay={350} closeDelay={100}>
            <HoverCardPrimitive.Trigger asChild><div>{children}</div></HoverCardPrimitive.Trigger>
            <HoverCardPrimitive.Portal>
                <HoverCardPrimitive.Content side="right" align="start" sideOffset={12} collisionPadding={10} className={cn('z-50 rounded-xl border border-border bg-popover p-4 text-popover-foreground shadow-lg outline-none origin-[--radix-hover-card-content-transform-origin]', popupMotion, className)}>
                    {content}
                </HoverCardPrimitive.Content>
            </HoverCardPrimitive.Portal>
        </HoverCardPrimitive.Root>
    );
};
