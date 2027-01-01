import { notificationService } from '../../services/notificationService';

import React, { useState } from 'react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { StoryTone } from '../../utils/types';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogOverlay, DialogFooter } from '../ui/Dialog';
import { SegmentedControl } from '../ui/SegmentedControl';
import { Button } from '../ui/Button';
import { SelectField } from '../ui/SelectField';
import { Input } from '../ui/Input';

export const GenerateStoryModal: React.FC<{ isOpen: boolean; onClose: () => void; }> = ({ isOpen, onClose }) => {
    const { workspaces, generateStoryFromPage } = useDashboard();
    const allPages = workspaces.flatMap(ws => ws.pages);
    
    const [selectedPageId, setSelectedPageId] = useState<string>(allPages[0]?.id || '');
    const [title, setTitle] = useState<string>(allPages[0] ? `${allPages[0].name} - AI story` : 'AI generated story');
    const [tone, setTone] = useState<StoryTone>('Executive');
    
    const handleGenerate = () => {
        if (!selectedPageId || !title.trim()) {
            notificationService.error("Please select a page and provide a title.");
            return;
        }
        generateStoryFromPage(selectedPageId, title.trim(), tone);
        onClose();
    };

    if (!isOpen) return null;

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogOverlay />
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Generate story with AI</DialogTitle>
                    <DialogDescription>Let AI create a narrative from one of your pages.</DialogDescription>
                </DialogHeader>
                <div className="p-6 space-y-4">
                    <div>
                        <label className="text-sm font-medium">Story title</label>
                        <Input
                            type="text"
                            value={title}
                            onChange={e => setTitle(e.target.value)}
                            className="mt-1"
                        />
                    </div>
                    <div>
                        <label className="text-sm font-medium">Page</label>
                        <SelectField
                            value={selectedPageId} options={allPages.map(page => [page.id, page.name])} className="mt-1"
                            onChange={id => {
                                setSelectedPageId(id);
                                const page = allPages.find(p => p.id === id);
                                if (page) setTitle(`${page.name} - AI story`);
                            }}
                        />
                    </div>
                    <div>
                        <span className="text-sm font-medium">Narrative tone</span>
                        <SegmentedControl isWide className="mt-1" label="Narrative tone" value={tone} onChange={setTone} options={(['Executive', 'Detailed', 'Casual'] as StoryTone[]).map(value => ({ value, label: value }))} />
                    </div>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>Cancel</Button>
                    <Button onClick={handleGenerate}>Generate story</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};
