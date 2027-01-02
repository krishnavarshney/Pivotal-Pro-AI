import { FC, ReactNode } from 'react';
import { Dialog as SheetPrimitive } from 'radix-ui';
import { cn } from './utils';
import { Dialog, DialogClose, DialogOverlay, InDialogContext, useDialogContentProps } from './Dialog';

/** A dialog that comes in from a side. */
export const Sheet = Dialog;

const sides = {
    left: 'inset-y-0 left-0 border-r data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left',
    right: 'inset-y-0 right-0 border-l data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right',
};

export const SheetContent: FC<{ children: ReactNode; label?: string; className?: string; side?: keyof typeof sides; hideCloseButton?: boolean }> = ({ children, label, className, side = 'right', hideCloseButton = false }) => (
    <>
        <DialogOverlay />
        <SheetPrimitive.Portal>
            {/* Gone before the overlay is. The other way round, one that opens again at once would lie below it. */}
            <SheetPrimitive.Content
                {...useDialogContentProps()}
                className={cn('fixed z-50 flex h-full flex-col border-border bg-card text-card-foreground shadow-lg ease-out focus:outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:duration-150 data-[state=open]:duration-300', sides[side], className)}
            >
                <InDialogContext.Provider value>
                    {label && <SheetPrimitive.Title asChild><span className="sr-only">{label}</span></SheetPrimitive.Title>}
                    {children}
                    {!hideCloseButton && <DialogClose />}
                </InDialogContext.Provider>
            </SheetPrimitive.Content>
        </SheetPrimitive.Portal>
    </>
);
export const SheetHeader: FC<{ children: ReactNode; className?: string }> = ({ children, className }) => (
    <div className={cn("flex flex-col space-y-2 text-center sm:text-left p-6", className)}>{children}</div>
);
export const SheetTitle: FC<{ children: ReactNode; className?: string }> = ({ children, className }) => (
    <SheetPrimitive.Title className={cn("text-lg font-semibold text-foreground", className)}>{children}</SheetPrimitive.Title>
);
