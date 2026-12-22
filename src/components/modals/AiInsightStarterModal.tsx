import React from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogOverlay, DialogFooter } from '../ui/Dialog';
import { Button } from '../ui/Button';
import { Sparkles as Sparkle } from 'lucide-react';

export const AiInsightStarterModal: React.FC<{
    isOpen: boolean;
    onClose: () => void;
    onConfirm: () => void;
}> = ({ isOpen, onClose, onConfirm }) => {
    
    if (!isOpen) return null;

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogOverlay />
            <DialogContent>
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <Sparkle size={20} className="text-primary"/>
                        Let AI suggest charts
                    </DialogTitle>
                    <DialogDescription>
                        AI looks at your data and makes a page with charts.
                    </DialogDescription>
                </DialogHeader>
                <div className="p-6">
                    <p className="text-sm text-muted-foreground">
                        It picks the fields that matter and adds calculated fields where they help. This can take a minute.
                    </p>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>Cancel</Button>
                    <Button onClick={onConfirm}>
                        <Sparkle size={16} /> Make the page
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};