import { notificationService } from '../../services/notificationService';
import React, { useState } from 'react';
import { Puzzle as PuzzlePiece } from 'lucide-react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { DashboardPage } from '../../utils/types';
import { Button } from '../ui/Button';
import { Dialog, DialogOverlay, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '../ui/Dialog';
import { inputClasses, textareaClasses } from '../ui/utils';

export const CreateTemplateModal: React.FC<{
    isOpen: boolean;
    onClose: () => void;
    page: DashboardPage | null;
}> = ({ isOpen, onClose, page }) => {
    const { createTemplateFromPage } = useDashboard();
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');

    const handleSave = () => {
        if (!page || !name.trim()) {
            notificationService.error("Enter a template name.");
            return;
        }
        createTemplateFromPage(page, { name, description });
        onClose();
    };

    if (!isOpen) return null;

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogOverlay />
            <DialogContent>
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2"><PuzzlePiece size={20}/> Save page as template</DialogTitle>
                    <DialogDescription>Create a reusable template from the current page's layout and widget configuration.</DialogDescription>
                </DialogHeader>
                <div className="p-6 space-y-4">
                    <input
                        type="text"
                        placeholder="Template name"
                        value={name}
                        onChange={e => setName(e.target.value)}
                        className={inputClasses}
                        autoFocus
                    />
                    <textarea
                        placeholder="Description"
                        value={description}
                        onChange={e => setDescription(e.target.value)}
                        className={textareaClasses}
                        rows={3}
                    />
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>Cancel</Button>
                    <Button onClick={handleSave}>Save template</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};