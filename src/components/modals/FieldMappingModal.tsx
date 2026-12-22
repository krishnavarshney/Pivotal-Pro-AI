import { FC, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { FieldType, Template } from '../../utils/types';
import { fillTemplate, suggestMappings } from '../../utils/templates';
import { Button } from '../ui/Button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogOverlay, DialogTitle } from '../ui/Dialog';
import { inputClasses } from '../ui/utils';

export const FieldMappingModal: FC<{ isOpen: boolean; onClose: () => void; template: Template | null; onBack?: () => void }> = ({ isOpen, onClose, template, onBack }) => {
    const { blendedFields, createPageFromTemplate } = useDashboard();
    const fields = [...blendedFields.dimensions, ...blendedFields.measures];
    const [mappings, setMappings] = useState(() => (template ? suggestMappings(template, fields) : new Map<string, string>()));
    if (!template) return null;

    const total = template.page.widgets?.length || 0;
    const ready = fillTemplate(template.page, mappings, fields).widgets!.length;
    const change = (id: string, name: string) => {
        const next = new Map(mappings);
        if (name) next.set(id, name);
        else next.delete(id);
        setMappings(next);
    };

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogOverlay />
            <DialogContent containerClassName="w-[95%] max-w-xl" className="max-h-[85vh] flex flex-col p-0">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        {onBack && <Button variant="ghost" size="icon" className="h-8 w-8 -ml-2" aria-label="Back" onClick={() => { onClose(); onBack(); }}><ArrowLeft size={16} /></Button>}
                        {template.name}
                    </DialogTitle>
                    <DialogDescription>Choose the columns it should use. Charts that need a column you don't have are left out.</DialogDescription>
                </DialogHeader>
                <div className="flex-grow overflow-y-auto p-6 space-y-4">
                    {template.requiredFields.map(({ id, displayName, description, type }) => (
                        <div key={id} className="grid sm:grid-cols-2 gap-x-4 gap-y-1.5 items-center">
                            <label htmlFor={`map-${id}`}>
                                <span className="block text-sm font-medium">{displayName}</span>
                                <span className="block text-xs text-muted-foreground">{description}</span>
                            </label>
                            <select id={`map-${id}`} value={mappings.get(id) || ''} onChange={e => change(id, e.target.value)} className={inputClasses}>
                                <option value="">Not in my data</option>
                                {(type === FieldType.MEASURE ? blendedFields.measures : blendedFields.dimensions).map(f => <option key={f.name} value={f.name}>{f.simpleName}</option>)}
                            </select>
                        </div>
                    ))}
                </div>
                <DialogFooter className="sm:items-center">
                    <span className="text-sm text-muted-foreground mr-auto">{ready} of {total} charts</span>
                    <Button variant="outline" onClick={onClose}>Cancel</Button>
                    <Button disabled={ready === 0} onClick={() => { createPageFromTemplate(template, mappings); onClose(); }}>Create page</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};
