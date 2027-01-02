import { ComponentProps, createContext, FC, ReactNode, useContext, useRef } from 'react';
import { Dialog as DialogPrimitive } from 'radix-ui';
import { X } from 'lucide-react';
import { cn } from './utils';
import { focusToKeep, returnFocus, useRadixLayer } from '../../hooks/useLayer';

const BeforeContext = createContext<{ current: HTMLElement | null }>({ current: null });
const InDialogContext = createContext(false);

/** True inside a dialog or a sheet. What opens from there has to scroll and take the focus by itself. */
export const useIsInDialog = () => useContext(InDialogContext);

export const Dialog: FC<{ open: boolean; onOpenChange: (open: boolean) => void; children: ReactNode }> = ({ open, onOpenChange, children }) => {
    const before = useRef<HTMLElement | null>(null);
    const wasOpen = useRef(false);
    // While drawing, because a field with autoFocus takes the focus before any effect runs
    if (open && !wasOpen.current) before.current = focusToKeep();
    wasOpen.current = open;
    useRadixLayer(open);
    return (
        <BeforeContext.Provider value={before}>
            <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>{children}</DialogPrimitive.Root>
        </BeforeContext.Provider>
    );
};

/** What dialogs and sheets share: the focus goes to the window itself and back to where it was, and a message on top can be used. */
export const useDialogContentProps = () => {
    const before = useContext(BeforeContext);
    const ref = useRef<HTMLDivElement>(null);
    return {
        ref,
        tabIndex: -1,
        'aria-describedby': undefined,
        onOpenAutoFocus: (event: Event) => { event.preventDefault(); ref.current?.focus({ preventScroll: true }); },
        onCloseAutoFocus: (event: Event) => { event.preventDefault(); returnFocus(before.current, ref.current); },
        // Radix hears the key before anything inside. What closes a list of its own says so.
        onEscapeKeyDown: (event: Event) => { if (document.activeElement?.hasAttribute('data-keeps-escape')) event.preventDefault(); },
        // The page below cannot be clicked while this is open. A click there is on a message, or on the button that opens it again while it still goes away.
        onInteractOutside: (event: Event) => { if ((event.target as Element).closest('#root, [role=status]')) event.preventDefault(); },
    };
};

export const DialogOverlay: FC<{ className?: string }> = ({ className }) => (
    <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className={cn('fixed inset-0 z-50 bg-[color-mix(in_srgb,var(--ink)_58%,transparent)] duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0', className)} />
    </DialogPrimitive.Portal>
);

export const DialogClose: FC = () => (
    <DialogPrimitive.Close className="absolute right-4 top-4 z-10 rounded-lg p-1.5 opacity-70 transition-opacity hover:bg-accent hover:opacity-100 no-hover:right-2.5 no-hover:top-2.5 no-hover:p-3">
        <X className="h-4 w-4" />
        <span className="sr-only">Close</span>
    </DialogPrimitive.Close>
);

export const DialogContent: FC<{ children: ReactNode; className?: string; containerClassName?: string; hideCloseButton?: boolean; label?: string;
    /** A question that has to be answered: a click beside it does not close it, and the focus is on [data-autofocus]. */
    isAlert?: boolean;
}> = ({ children, className, containerClassName, isAlert = false, hideCloseButton = isAlert, label }) => {
    const { ref, ...props } = useDialogContentProps();
    return (
    <DialogPrimitive.Portal>
        <DialogPrimitive.Content
            {...props} ref={ref}
            {...(isAlert && {
                role: 'alertdialog',
                onInteractOutside: event => event.preventDefault(),
                onOpenAutoFocus: event => { event.preventDefault(); ref.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus(); },
            } satisfies ComponentProps<typeof DialogPrimitive.Content>)}
            // "translate" and not "transform", which the opening motion needs for itself
            className={cn('fixed left-1/2 top-1/2 z-50 grid w-[calc(100%-2rem)] max-w-lg grid-cols-[minmax(0,1fr)] gap-4 [translate:-50%_-50%] focus:outline-none duration-200 data-[state=closed]:duration-100 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-[0.99] data-[state=open]:zoom-in-[0.98]', containerClassName)}
        >
            <InDialogContext.Provider value>
                <div className={cn('relative flex w-full flex-col rounded-2xl bg-card text-card-foreground shadow-xl', className)}>
                    {label && <DialogPrimitive.Title asChild><span className="sr-only">{label}</span></DialogPrimitive.Title>}
                    {children}
                    {!hideCloseButton && <DialogClose />}
                </div>
            </InDialogContext.Provider>
        </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
    );
};

export const DialogHeader: FC<{ children: ReactNode; className?: string }> = ({ children, className }) => (
    <div className={cn("flex flex-col space-y-1.5 p-4 pb-0 pr-12 [&:has(+[data-footer])]:pb-6 md:p-6 md:pb-0 md:pr-14", className)}>{children}</div>
);

export const DialogTitle: FC<{ children: ReactNode; className?: string }> = ({ children, className }) => (
    <DialogPrimitive.Title className={cn("text-xl font-bold leading-tight font-display", className)}>{children}</DialogPrimitive.Title>
);
export const DialogDescription: FC<{ children: ReactNode; className?: string }> = ({ children, className }) => (
    <p className={cn("text-sm text-muted-foreground", className)}>{children}</p>
);
export const DialogFooter: FC<{ children: ReactNode; className?: string }> = ({ children, className }) => (
    <div data-footer className={cn("flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2 gap-2 sm:gap-0 px-4 py-3 md:px-6 md:py-4 border-t border-border bg-secondary/50 rounded-b-2xl", className)}>{children}</div>
);

export { InDialogContext };
