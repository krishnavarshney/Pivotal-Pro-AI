import { useState, useEffect, FC } from 'react';
import { Pill, FilterConfig, FilterCondition } from '../../utils/types';
import { Button } from '../ui/Button';
import { Dialog, DialogOverlay, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../ui/Dialog';
import { firstCondition, FilterInput } from './FilterInput';
import { Filter, ArrowLeft } from 'lucide-react';

import { notificationService } from '../../services/notificationService';

export const FilterConfigModal: FC<{ isOpen: boolean; onClose: () => void; pill: Pill | null; onSave: (p: Pill) => void; onBack?: () => void }> = ({ isOpen, onClose, pill, onSave, onBack }) => {
    const [config, setConfig] = useState<FilterConfig>({ condition: FilterCondition.IS_ONE_OF, values: [] });
    
    useEffect(() => {
        if (pill) {
            setConfig({
                condition: pill.filter?.condition ?? firstCondition(pill.type),
                values: pill.filter?.values || [],
            });
        }
    }, [pill]);

    if (!isOpen || !pill) return null;

    const handleSave = () => {
        onSave({ ...pill, filter: config });
        
        notificationService.success(`Filter on ${pill.simpleName} saved.`);

        onClose();
    };

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogOverlay />
            <DialogContent>
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        {onBack && (
                            <Button variant="ghost" size="icon" aria-label="Back" className="h-8 w-8 -ml-2 mr-2" onClick={onBack}>
                                <ArrowLeft size={16} />
                            </Button>
                        )}
                        <Filter size={20} /> Configure filter: {pill.simpleName}
                    </DialogTitle>
                </DialogHeader>
                <div className="p-6"><FilterInput pill={pill} config={config} onChange={setConfig} /></div>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>Cancel</Button>
                    <Button onClick={handleSave}>Save</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};
