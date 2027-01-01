
import React, { useContext, useId, useRef, createContext, FC, ReactNode } from 'react';
import ReactDOM from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { X } from 'lucide-react';
import { cn } from './utils';
import { useEscape, useFocusTrap } from '../../hooks/useLayer';

const DialogContext = createContext({
    open: false,
    titleId: '',
    onOpenChange: (_open: boolean) => {}
});

export const Dialog: FC<{ open: boolean; onOpenChange: (open: boolean) => void; children: ReactNode }> = ({ open, onOpenChange, children }) => {
    const titleId = useId();
    useEscape(open, () => onOpenChange(false));

    if (typeof document === 'undefined') return null;

    return ReactDOM.createPortal(
        <DialogContext.Provider value={{ open, onOpenChange, titleId }}>
            <AnimatePresence>
                {open && React.Children.map(children, (child, index) => {
                    if (React.isValidElement(child)) {
                        return React.cloneElement(child, { key: child.key || `dialog-child-${index}` } as any);
                    }
                    return child;
                })}
            </AnimatePresence>
        </DialogContext.Provider>,
        document.body
    );
};

export const DialogOverlay: FC = () => {
    const { onOpenChange } = useContext(DialogContext);
    const MotionDiv = motion.div as any;
    return <MotionDiv className="fixed inset-0 z-50 bg-[color-mix(in_srgb,var(--ink)_58%,transparent)]" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} transition={{duration:0.2}} onClick={() => onOpenChange(false)} />;
};

export const DialogContent: FC<{ children: ReactNode; className?: string; containerClassName?: string; hideCloseButton?: boolean; label?: string }> = ({ children, className, containerClassName, hideCloseButton = false, label }) => {
    const { onOpenChange, titleId } = useContext(DialogContext);
    const contentRef = useRef<HTMLDivElement>(null);
    useFocusTrap(contentRef);
    const MotionDiv = motion.div as any;
    return (
        <div className={cn("fixed left-[50%] top-[50%] z-50 grid grid-cols-[minmax(0,1fr)] w-[calc(100%-2rem)] max-w-lg translate-x-[-50%] translate-y-[-50%] gap-4", containerClassName)} onClick={(e) => e.stopPropagation()}>
             <MotionDiv
                initial={{ opacity: 0, scale: 0.98, y: 8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.99, transition: { duration: 0.12 } }}
                transition={{ type: "spring", visualDuration: 0.28, bounce: 0 }}
                className={cn("relative flex w-full flex-col rounded-2xl text-card-foreground shadow-xl bg-card focus:outline-none", className)}
                ref={contentRef}
                tabIndex={-1}
                role="dialog"
                aria-labelledby={label ? undefined : titleId}
                aria-label={label}
                aria-modal="true"
            >
                {children}
                {!hideCloseButton && (
                    <button onClick={() => onOpenChange(false)} className="absolute right-4 top-4 rounded-lg opacity-70 ring-offset-background transition-opacity hover:opacity-100 hover:bg-accent disabled:pointer-events-none z-10 p-1.5 no-hover:right-2.5 no-hover:top-2.5 no-hover:p-3">
                        <X className="h-4 w-4" />
                        <span className="sr-only">Close</span>
                    </button>
                )}
            </MotionDiv>
        </div>
    );
};

export const DialogHeader: FC<{ children: ReactNode; className?: string }> = ({ children, className }) => (
    <div className={cn("flex flex-col space-y-1.5 p-4 pb-0 pr-12 [&:has(+[data-footer])]:pb-6 md:p-6 md:pb-0 md:pr-14", className)}>{children}</div>
);

export const DialogTitle: FC<{ children: ReactNode; className?: string }> = ({ children, className }) => {
    const { titleId } = useContext(DialogContext);
    return <h2 id={titleId} className={cn("text-xl font-bold leading-tight font-display", className)}>{children}</h2>;
};
export const DialogDescription: FC<{ children: ReactNode; className?: string }> = ({ children, className }) => (
    <p className={cn("text-sm text-muted-foreground", className)}>{children}</p>
);
export const DialogFooter: FC<{ children: ReactNode; className?: string }> = ({ children, className }) => (
    <div data-footer className={cn("flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2 gap-2 sm:gap-0 px-4 py-3 md:px-6 md:py-4 border-t border-border bg-secondary/50 rounded-b-2xl", className)}>{children}</div>
);