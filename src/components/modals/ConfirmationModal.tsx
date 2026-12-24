
import { useState, FC } from 'react';
import { AlertCircle } from 'lucide-react';
import { Button } from '../ui/Button';
import { Dialog, DialogOverlay, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../ui/Dialog';

export const ConfirmationModal: FC<{ isOpen: boolean; onClose: () => void; title: string; message: string; onConfirm: () => void | Promise<void>; confirmLabel?: string; cancelLabel?: string; onCancel?: () => void; }> = ({ isOpen, onClose, title, message, onConfirm, confirmLabel = 'Confirm', cancelLabel = 'Cancel', onCancel }) => {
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
            <DialogContent className="max-w-md">
                <DialogHeader className="text-left">
                    <DialogTitle className="flex items-center gap-2">
                        <AlertCircle size={24} className="text-destructive"/> 
                        {title}
                    </DialogTitle>
                </DialogHeader>
                <div className="px-6 pb-6">
                    <p className="text-muted-foreground">{message}</p>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={cancel} disabled={isConfirming}>{cancelLabel}</Button>
                    <Button variant="destructive" onClick={handleConfirm} disabled={isConfirming}>
                        {isConfirming && <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-current mr-2" />}
                        {confirmLabel}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};
