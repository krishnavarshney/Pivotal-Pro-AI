import { notificationService } from '../../services/notificationService';

import { useState, useEffect, FC } from 'react';
import { Field } from '../../utils/types';
import { Button } from '../ui/Button';
import { Dialog, DialogOverlay, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '../ui/Dialog';
import { Input } from '../ui/Input';

export const SplitColumnModal: FC<{ isOpen: boolean; onClose: () => void; field: Field | null; onConfirm: (payload: any) => void; }> = ({ isOpen, onClose, field, onConfirm }) => {
    const [delimiter, setDelimiter] = useState('');
    const [newColumnNames, setNewColumnNames] = useState<string[]>([]);
    const [numCols, setNumCols] = useState(2);

    useEffect(() => {
        if (field) {
            setNewColumnNames(Array.from({ length: numCols }, (_, i) => `${field.simpleName} ${i + 1}`));
        }
    }, [field, numCols]);

    if (!isOpen || !field) return null;

    const handleSave = () => {
        if (!delimiter) { notificationService.error("Please enter a delimiter."); return; }
        onConfirm({ fieldName: field.name, delimiter, newColumnNames });
        onClose();
    };
    
    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogOverlay />
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Split column: {field.simpleName}</DialogTitle>
                    <DialogDescription>Split this column into multiple new columns based on a delimiter.</DialogDescription>
                </DialogHeader>
                <div className="p-6 space-y-4">
                    <Input type="text" placeholder="Delimiter (e.g., ',', '-', ' ')" value={delimiter} onChange={e => setDelimiter(e.target.value)} />
                    <Input type="number" min="2" placeholder="Number of new columns" value={numCols} onChange={e => setNumCols(parseInt(e.target.value) || 2)} />
                    <div className="space-y-2">
                        <label className="text-sm font-medium">New column names</label>
                        {newColumnNames.map((name, i) => (
                             <Input key={i} type="text" value={name} onChange={e => setNewColumnNames(names => names.map((n, idx) => idx === i ? e.target.value : n))} />
                        ))}
                    </div>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>Cancel</Button>
                    <Button onClick={handleSave}>Split</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};
