import { FC, ReactNode, useRef, useState } from 'react';
import { HoverCard as HoverCardPrimitive } from 'radix-ui';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { cn, popupMotion } from './utils';

/** Shows more about something while the mouse rests on it or the keyboard is there. A touch screen has neither. */
export const HoverCard: FC<{ children: ReactNode; content: ReactNode; isDisabled?: boolean; className?: string }> = ({ children, content, isDisabled = false, className }) => {
    const [isOpen, setIsOpen] = useState(false);
    // Who clicks has seen enough, and the card would lie over what comes next. Until the mouse points here again.
    const isQuiet = useRef(false);
    const isTouch = useMediaQuery('(hover: none)');
    // Not only closed: Radix holds on to every touch, which the browser reports as an error
    if (isTouch) return <div>{children}</div>;
    return (
        <HoverCardPrimitive.Root open={isOpen && !isDisabled} onOpenChange={open => setIsOpen(open && !isQuiet.current)} openDelay={350} closeDelay={100}>
            {/* A click gives the focus too, and is no wish to read more */}
            <HoverCardPrimitive.Trigger asChild onPointerDown={() => { isQuiet.current = true; setIsOpen(false); }} onPointerLeave={() => { isQuiet.current = false; }} onFocus={event => { if (!event.target.matches(':focus-visible')) event.preventDefault(); }}><div>{children}</div></HoverCardPrimitive.Trigger>
            <HoverCardPrimitive.Portal>
                <HoverCardPrimitive.Content side="right" align="start" sideOffset={12} collisionPadding={10} className={cn('z-50 rounded-xl border border-border bg-popover p-4 text-popover-foreground shadow-lg outline-none origin-[--radix-hover-card-content-transform-origin]', popupMotion, className)}>
                    {content}
                </HoverCardPrimitive.Content>
            </HoverCardPrimitive.Portal>
        </HoverCardPrimitive.Root>
    );
};
