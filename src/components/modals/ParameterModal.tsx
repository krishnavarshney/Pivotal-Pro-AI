
import { useState, FC } from 'react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { Parameter } from '../../utils/types';
import { Dialog, DialogOverlay, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '../ui/Dialog';
import { Button } from '../ui/Button';
import { cn, inputClasses } from '../ui/utils';
import { Plus, Trash2, Pencil } from 'lucide-react';
import { notificationService } from '../../services/notificationService';

export const ParameterModal: FC<{ isOpen: boolean; onClose: () => void; }> = ({ isOpen, onClose }) => {
    const { parameters, addParameter, removeParameter, updateParameter, openInputModal } = useDashboard();
    const [newName, setNewName] = useState('');
    const [newType, setNewType] = useState<'string' | 'number'>('string');
    const [newDefaultValue, setNewDefaultValue] = useState<string | number>('');

    const handleAdd = () => {
        if (!newName.trim()) return;
        if (parameters.some(p => p.name === newName.trim())) {
            notificationService.error('There is already a parameter with this name.');
            return;
        }
        addParameter({
            name: newName.trim(),
            type: newType,
            currentValue: newType === 'number' ? Number(newDefaultValue) : newDefaultValue,
        });
        setNewName('');
        setNewDefaultValue('');
    };

    const handleEditName = (param: Parameter) => {
        openInputModal({
            title: 'Edit parameter name',
            inputLabel: 'New name',
            initialValue: param.name,
            onConfirm: (value) => {
                updateParameter(param.id, { name: value });
            }
        });
    };

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogOverlay />
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>
                        Parameters
                    </DialogTitle>
                    <DialogDescription>A value you can use in formulas and change in one place.</DialogDescription>
                </DialogHeader>
                <div className="p-6 max-h-[60vh] overflow-y-auto space-y-4">
                    <div className="space-y-2">
                        {parameters.map(p => (
                            <div key={p.id} className="flex items-center justify-between p-2 bg-secondary rounded-lg">
                                <div className="flex flex-col">
                                    <span className="font-semibold text-sm">{p.name}</span>
                                </div>
                                <div className="flex items-center gap-1">
                                    <input
                                        key={String(p.currentValue)} type={p.type === 'number' ? 'number' : 'text'} aria-label={`Value of ${p.name}`} defaultValue={String(p.currentValue)}
                                        onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()}
                                        onBlur={e => updateParameter(p.id, { currentValue: p.type === 'number' ? Number(e.target.value) : e.target.value })}
                                        className={`${inputClasses} h-8 w-32`}
                                    />
                                    <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Rename ${p.name}`} onClick={() => handleEditName(p)}><Pencil size={16} /></Button>
                                    <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" aria-label={`Delete ${p.name}`} onClick={() => removeParameter(p.id)}><Trash2 size={16} /></Button>
                                </div>
                            </div>
                        ))}
                    </div>
                     <div className={cn('space-y-3', parameters.length > 0 && 'border-t border-border pt-4')}>
                        <h4 className="text-sm font-medium">New parameter</h4>
                        <input type="text" placeholder="Name" aria-label="Parameter name" value={newName} onChange={e => setNewName(e.target.value)} className={inputClasses}/>
                        <div className="flex gap-2">
                            <select aria-label="Type" value={newType} onChange={e => setNewType(e.target.value as any)} className={inputClasses}>
                                <option value="string">Text</option>
                                <option value="number">Number</option>
                            </select>
                             <input type={newType} placeholder="Value" aria-label="Value" value={String(newDefaultValue)} onChange={e => setNewDefaultValue(e.target.value)} className={inputClasses}/>
                        </div>
                        <Button onClick={handleAdd} disabled={!newName.trim()} className="w-full"><Plus size={16} /> Add parameter</Button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
};
