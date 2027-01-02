
import { useState, FC } from 'react';
import { Button } from '../ui/Button';
import { Dialog, DialogOverlay, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../ui/Dialog';
import { Spinner } from '../ui/Spinner';

export const ConfirmationModal: FC<{ isOpen: boolean; onClose: () => void; title: string; message: string; onConfirm: () => void | Promise<void>; confirmLabel?: string; cancelLabel?: string; onCancel?: () => void; }> = ({ isOpen, onClose, title, message, onConfirm, confirmLabel = title.split(' ')[0], cancelLabel = 'Cancel', onCancel }) => {
    const [isConfirming, setIsConfirming] = useState(false);

    if (!isOpen) return null;

    const cancel = () => {
        onClose();
        onCancel?.();
    };

    const handleConfirm = async () => {
        setIsConfirming(true);
        try {
            await onConfirm();
        } catch (error) {
            console.error("Confirmation action failed:", error);
            // Optionally show a toast notification here
        } finally {
            setIsConfirming(false);
            onClose();
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={cancel}>
            <DialogOverlay />
            <DialogContent isAlert className="max-w-md">
                <DialogHeader className="text-left">
                    <DialogTitle>
                        {title}
                    </DialogTitle>
                </DialogHeader>
                <div className="px-4 pb-6 pt-2 md:px-6">
                    <p className="text-sm leading-relaxed text-muted-foreground">{message}</p>
                </div>
                <DialogFooter>
                    <Button data-autofocus variant="outline" onClick={cancel} disabled={isConfirming}>{cancelLabel}</Button>
                    <Button variant="destructive" onClick={handleConfirm} disabled={isConfirming}>
                        {isConfirming && <Spinner />}
                        {confirmLabel}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};
