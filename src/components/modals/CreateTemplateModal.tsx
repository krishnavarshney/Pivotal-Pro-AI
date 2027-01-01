import { notificationService } from '../../services/notificationService';
import React, { useState } from 'react';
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
                    <DialogTitle>Save page as template</DialogTitle>
                    <DialogDescription>Use this layout again, with other data.</DialogDescription>
                </DialogHeader>
                <div className="p-6 space-y-4">
                    <label className="block space-y-1.5 text-sm font-medium"><span>Name</span>
                    <input
                        type="text"
                        placeholder="Such as Monthly report"
                        value={name}
                        onChange={e => setName(e.target.value)}
                        className={inputClasses}
                        autoFocus
                    /></label>
                    <label className="block space-y-1.5 text-sm font-medium"><span>Description</span>
                    <textarea
                        placeholder="What it is good for"
                        value={description}
                        onChange={e => setDescription(e.target.value)}
                        className={textareaClasses}
                        rows={3}
                    /></label>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>Cancel</Button>
                    <Button onClick={handleSave}>Save template</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};