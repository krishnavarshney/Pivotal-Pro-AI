import { v4 as newId } from 'uuid';
import { FieldTypeIcon } from '../../components/ui/FieldTypeIcon';
import React, { useState, useEffect, useMemo } from 'react';
import * as _ from 'lodash-es';
import { useDashboard } from '../../contexts/DashboardProvider';
import { Pill, FilterConfig, FieldType, Field, AggregationType } from '../../utils/types';
import { describeFilter } from '../../utils/describeFilter';
import { SearchField } from '../arc/SearchField';
import { Button } from '../ui/Button';
import { Dialog, DialogOverlay, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../ui/Dialog';
import { firstCondition, FilterInput } from './FilterInput';
import { X, ChevronDown as CaretDown, CheckCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

const FilterCard: React.FC<{
    pill: Pill;
    onChange: (newConfig: FilterConfig) => void;
    onRemove: () => void;
}> = ({ pill, onChange, onRemove }) => {
    const { getFieldLabel } = useDashboard();
    const [isExpanded, setExpanded] = useState(!pill.filter?.values?.length);
    const MotionSection = motion.section as any;

    const summary = describeFilter(pill) || <span className="text-amber-600 dark:text-amber-400">Not set yet</span>;

    return (
        <div className="bg-card rounded-lg border border-border">
            <div className="flex items-center">
                {/* A new one takes the focus, because the button that made it is gone */}
                <button type="button" autoFocus={isExpanded} aria-expanded={isExpanded} onClick={() => setExpanded(!isExpanded)} className="flex min-h-11 min-w-0 flex-grow items-center rounded-lg p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
                <span className="flex-grow font-semibold text-sm text-foreground truncate pr-2">{getFieldLabel(pill)}</span>
                <span className="text-xs text-muted-foreground truncate hidden sm:block">{summary}</span>
                <CaretDown aria-hidden size={16} className={`ml-2 flex-shrink-0 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`} />
                </button>
                <button type="button" onClick={onRemove} aria-label={`Remove filter on ${pill.simpleName}`} className="mr-2 p-1.5 no-hover:mr-0 no-hover:p-3 rounded-full hover:bg-destructive/10 text-muted-foreground hover:text-destructive"><X size={14}/></button>
            </div>
            <AnimatePresence initial={false}>
                {isExpanded && (
                    <MotionSection
                        key="content"
                        initial="collapsed"
                        animate="open"
                        exit="collapsed"
                        variants={{ open: { opacity: 1, height: 'auto' }, collapsed: { opacity: 0, height: 0 } }}
                        transition={{ duration: 0.3, ease: [0.04, 0.62, 0.23, 0.98] }}
                        className="overflow-hidden border-t border-border"
                    >
                        {pill.filter && <div className="p-3"><FilterInput pill={pill} config={pill.filter} onChange={onChange} /></div>}
                    </MotionSection>
                )}
            </AnimatePresence>
        </div>
    );
};


export const PageFiltersModal: React.FC<{ isOpen: boolean; onClose: () => void; }> = ({ isOpen, onClose }) => {
    const { globalFilters, setGlobalFilters, blendedFields } = useDashboard();
    const [localFilters, setLocalFilters] = useState<Pill[]>([]);
    const [searchTerm, setSearchTerm] = useState('');

    useEffect(() => {
        if(isOpen) {
            setLocalFilters(_.cloneDeep(globalFilters));
        }
    }, [isOpen, globalFilters]);

    const allFields = useMemo(() => [...blendedFields.dimensions, ...blendedFields.measures], [blendedFields]);
    const availableFields = useMemo(() => {
        const activeFieldNames = new Set(localFilters.map(f => f.name));
        return allFields.filter(f => !activeFieldNames.has(f.name) && f.simpleName.toLowerCase().includes(searchTerm.toLowerCase()));
    }, [allFields, localFilters, searchTerm]);

    const handleAddField = (field: Field) => {
        const newPill: Pill = {
            id: newId(),
            name: field.name,
            simpleName: field.simpleName,
            type: field.type,
            aggregation: field.type === FieldType.MEASURE ? AggregationType.SUM : AggregationType.COUNT,
            filter: {
                condition: firstCondition(field.type),
                values: []
            }
        };
        setLocalFilters(current => [...current, newPill]);
    };

    const handleUpdateFilter = (pillId: string, newConfig: FilterConfig) => {
        setLocalFilters(current => current.map(p => p.id === pillId ? { ...p, filter: newConfig } : p));
    };
    
    const handleRemoveFilter = (pillId: string) => {
        setLocalFilters(current => current.filter(p => p.id !== pillId));
    };

    const handleSave = () => {
        setGlobalFilters(localFilters);
        onClose();
    };

    if (!isOpen) return null;
    
    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogOverlay />
            <DialogContent containerClassName="w-[95%] max-w-4xl" className="h-[80vh] flex flex-col p-0">
                <DialogHeader>
                    <DialogTitle>Page filters</DialogTitle>
                </DialogHeader>

                <div className="flex-grow flex flex-col md:flex-row gap-6 p-6 min-h-0 overflow-y-auto">
                    {/* Left Panel: Available Fields */}
                    <div className="flex flex-col border border-border bg-secondary/30 rounded-xl p-3 md:w-1/2">
                        <h3 className="font-semibold text-foreground px-1 pb-2 flex-shrink-0">Available fields</h3>
                        <SearchField placeholder="Search fields..." value={searchTerm} onChange={setSearchTerm} className="mb-2 flex-shrink-0" />
                        <div className="space-y-1 flex-grow overflow-y-auto">
                            {availableFields.map(field => (
                                <button key={field.name} onClick={() => handleAddField(field)} className="w-full flex items-center gap-2 p-2 no-hover:min-h-10 rounded-md hover:bg-accent text-sm text-left">
                                    <FieldTypeIcon type={field.type} />
                                    <span className="font-medium">{field.simpleName}</span>
                                </button>
                            ))}
                        </div>
                    </div>
                    
                    {/* Right Panel: Active Filters */}
                    <div className="flex flex-col border border-border bg-secondary/30 rounded-xl p-3 md:w-1/2">
                         <h3 className="font-semibold text-foreground px-1 pb-2 flex-shrink-0">Active filters ({localFilters.length})</h3>
                        <div className="space-y-2 flex-grow overflow-y-auto">
                            {localFilters.length > 0 ? (
                                localFilters.map(pill => (
                                    <FilterCard 
                                        key={pill.id} 
                                        pill={pill} 
                                        onChange={(config) => handleUpdateFilter(pill.id, config)}
                                        onRemove={() => handleRemoveFilter(pill.id)}
                                    />
                                ))
                            ) : (
                                <div className="flex items-center justify-center h-full text-muted-foreground text-sm p-4">
                                    <p>Pick a field to filter by.</p>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>Cancel</Button>
                    <Button onClick={handleSave}><CheckCircle size={16}/> Apply filters</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};
