import { CSSProperties, FC, ReactNode, useEffect, useId, useRef } from 'react';
import { Popover as PopoverPrimitive } from 'radix-ui';
import { cn, popupMotion } from './utils';
import { holdTab, useRadixLayer } from '../../hooks/useLayer';
import { useIsInDialog } from './Dialog';

const ALIGN = { left: 'start', start: 'start', center: 'center', right: 'end', end: 'end' } as const;

export const Popover: FC<{
    isOpen: boolean;
    onClose: () => void;
    /** A button that opens it with its own click. */
    trigger: ReactNode;
    children: ReactNode | ((props: { close: () => void }) => ReactNode);
    contentClassName?: string;
    align?: keyof typeof ALIGN;
    placement?: 'top' | 'bottom' | 'left' | 'right';
    offset?: number;
    contentStyle?: CSSProperties;
}> = ({ isOpen, onClose, trigger, children, contentClassName = 'w-64', align = 'center', placement = 'bottom', offset = 8, contentStyle }) => {
    const anchor = useRef<HTMLDivElement>(null);
    const content = useRef<HTMLDivElement>(null);
    const id = useId();
    const isInDialog = useIsInDialog();
    useRadixLayer(isOpen);

    const enter = () => {
        const element = content.current;
        const button = anchor.current?.querySelector('button');
        if (!element) return;
        element.setAttribute('aria-label', button?.getAttribute('aria-label') ?? button?.textContent ?? '');
        // For a dialog that is opened from in here, which gives the focus back to this button
        if (button && !button.id) button.id = id;
        element.setAttribute('data-opener', button?.id ?? '');
        (element.querySelector<HTMLElement>('[data-autofocus]') ?? element).focus({ preventScroll: true });
    };

    useEffect(() => {
        const button = anchor.current?.querySelector('button');
        button?.setAttribute('aria-expanded', String(isOpen));
        if (!isOpen) return;
        // Opened again while it was still going away: Radix only asks for the focus when it is drawn anew
        enter();
        return () => { if (content.current?.contains(document.activeElement)) button?.focus({ preventScroll: true }); };
    }, [isOpen]);

    return (
        // A dialog stops everything outside it from scrolling, and this is drawn outside
        <PopoverPrimitive.Root open={isOpen} onOpenChange={open => { if (!open) onClose(); }} modal={isInDialog}>
            <PopoverPrimitive.Anchor asChild><div ref={anchor} className="inline-block">{trigger}</div></PopoverPrimitive.Anchor>
            <PopoverPrimitive.Portal>
                <PopoverPrimitive.Content
                    ref={content} side={placement} align={ALIGN[align]} sideOffset={offset} collisionPadding={10} tabIndex={-1} style={contentStyle}
                    onOpenAutoFocus={event => { event.preventDefault(); enter(); }}
                    onCloseAutoFocus={event => event.preventDefault()}
                    // The button closes it with its own click
                    onInteractOutside={event => { if (anchor.current?.contains(event.target as Node)) event.preventDefault(); }}
                    // It lies at the end of the page, where the Tab key would leave the app
                    onKeyDown={event => holdTab(event.currentTarget, event)}
                    className={cn('z-50 max-h-[--radix-popover-content-available-height] overflow-y-auto rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-md outline-none origin-[--radix-popover-content-transform-origin] no-hover:[&_button]:min-h-10', popupMotion, contentClassName)}
                >
                    {typeof children === 'function' ? children({ close: onClose }) : children}
                </PopoverPrimitive.Content>
            </PopoverPrimitive.Portal>
        </PopoverPrimitive.Root>
    );
};
