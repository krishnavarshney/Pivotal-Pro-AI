import { useState, useMemo, useEffect, FC } from 'react';
import { FieldTypeIcon } from '../../../components/ui/FieldTypeIcon';
import { useDashboard } from '../../../contexts/DashboardProvider';
import { Field, DND_ITEM_TYPE, FieldDragItem } from '../../../utils/types';
import { FieldInfoPopover } from '../../ui/FieldInfoPopover';
import { cn } from '../../ui/utils';
import { SearchField } from '../../arc/SearchField';
import { Checkbox } from '../../ui/Checkbox';
import { useDrag } from 'react-dnd';
import { getEmptyImage } from 'react-dnd-html5-backend';
import * as _ from 'lodash-es';

const SelectableFieldRow: FC<{ field: Field }> = ({ field }) => {
    const { editingWidgetState, toggleFieldInEditorShelves } = useDashboard();
    
    const isChecked = useMemo(() => {
        if (!editingWidgetState) return false;
        const allPills = _.flatMap(Object.values(editingWidgetState.shelves), shelf => Array.isArray(shelf) ? shelf : []);
        return allPills.some(p => p.name === field.name);
    }, [editingWidgetState, field.name]);

    const handleToggle = () => {
        toggleFieldInEditorShelves(field);
    };

    const [{ isDragging }, drag, dragPreview] = useDrag(() => ({
        type: DND_ITEM_TYPE.FIELD,
        item: { name: field.name, simpleName: field.simpleName, type: field.type, isCalculated: field.isCalculated, formula: field.formula } as FieldDragItem,
        collect: (monitor) => ({ isDragging: !!monitor.isDragging() }),
    }));

    useEffect(() => {
        dragPreview(getEmptyImage(), { captureDraggingState: true });
    }, [dragPreview]);

    
    return (
        <FieldInfoPopover field={field} isDragging={isDragging}>
            <div className={cn('flex items-center gap-2.5 rounded-lg px-2.5 transition-colors hover:bg-accent', isChecked && 'bg-primary/10 hover:bg-primary/15', isDragging && 'opacity-30')}>
                <Checkbox checked={isChecked} onCheckedChange={handleToggle} aria-label={`Select ${field.simpleName}`} />
                <div ref={drag as any} onClick={handleToggle} className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 py-2 active:cursor-grabbing">
                    <FieldTypeIcon type={field.type} size={14} />
                    <span className="truncate text-sm font-medium text-foreground">{field.simpleName}</span>
                </div>
            </div>
        </FieldInfoPopover>
    );
};


export const FieldsPanel: FC = () => {
    const { blendedFields } = useDashboard();
    const [fieldSearch, setFieldSearch] = useState('');

    const filteredFields = useMemo(() => {
        const lowerSearch = fieldSearch.toLowerCase();
        return {
            dimensions: blendedFields.dimensions.filter(f => f.simpleName.toLowerCase().includes(lowerSearch)),
            measures: blendedFields.measures.filter(f => f.simpleName.toLowerCase().includes(lowerSearch)),
        };
    }, [blendedFields, fieldSearch]);
    
    return (
        <div className="flex flex-col h-full">
            <div className="p-3">
                <SearchField placeholder="Search fields..." value={fieldSearch} onChange={setFieldSearch} />
            </div>
            <div className="flex-grow space-y-4 overflow-y-auto px-3 pb-4">
                {filteredFields.dimensions.length > 0 && (
                    <div>
                        <h3 className="mb-1.5 px-2.5 text-xs font-medium text-muted-foreground">Categories</h3>
                        <div className="space-y-0.5">{filteredFields.dimensions.map(f => <SelectableFieldRow key={f.name} field={f} />)}</div>
                    </div>
                )}
                 {filteredFields.measures.length > 0 && (
                    <div>
                        <h3 className="mb-1.5 px-2.5 text-xs font-medium text-muted-foreground">Numbers</h3>
                        <div className="space-y-0.5">{filteredFields.measures.map(f => <SelectableFieldRow key={f.name} field={f} />)}</div>
                    </div>
                )}
            </div>
        </div>
    );
};