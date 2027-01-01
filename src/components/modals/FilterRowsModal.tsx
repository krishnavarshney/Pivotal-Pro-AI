import { FC, useDeferredValue, useMemo, useState } from 'react';
import { ListFilter } from 'lucide-react';
import { distinctValues } from '../../hooks/useDistinctValues';
import { hasCondition, keepsRow } from '../../utils/dataProcessing/filtering';
import { AggregationType, FilterConfig, FilterRowsPayload, FilterRowsRequest, Pill } from '../../utils/types';
import { SegmentedControl } from '../arc/SegmentedControl';
import { Button } from '../ui/Button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogOverlay, DialogTitle } from '../ui/Dialog';
import { inputClasses } from '../ui/utils';
import { firstCondition, FilterInput } from './FilterInput';

const MODES = [{ value: 'keep', label: 'Keep rows' }, { value: 'remove', label: 'Remove rows' }] as const;

/** Takes rows out of a source for good, or until the step is removed. Says how many before it does. */
export const FilterRowsModal: FC<FilterRowsRequest & { onClose: () => void }> = ({ availableFields, rows, firstField, onConfirm, onClose }) => {
    const [name, setName] = useState(firstField ?? availableFields[0].name);
    const field = availableFields.find(candidate => candidate.name === name)!;
    const [mode, setMode] = useState<FilterRowsPayload['mode']>('remove');
    const [config, setConfig] = useState<FilterConfig>({ condition: firstCondition(field.type), values: [] });

    const options = useMemo(() => distinctValues(rows, name), [rows, name]);
    const pill: Pill = { id: name, name, simpleName: field.simpleName, type: field.type, aggregation: AggregationType.COUNT, filter: config };
    const payload = useMemo<FilterRowsPayload>(() => ({ fieldName: name, fieldType: field.type, mode, ...config }), [name, field.type, mode, config]);

    // Counting half a million rows must not hold up the typing
    const counted = useDeferredValue(payload);
    const kept = useMemo(() => {
        const keeps = keepsRow(counted);
        let count = 0;
        for (const row of rows) if (keeps(row)) count++;
        return count;
    }, [rows, counted]);

    const isReady = hasCondition(pill);
    const removesAll = isReady && kept === 0;
    const all = rows.length.toLocaleString();
    const message = !isReady ? 'Fill in the condition to see what happens.'
        : removesAll ? 'This would remove every row.'
        : kept === rows.length ? `No rows go. All ${all} stay.`
        : `${(rows.length - kept).toLocaleString()} of ${all} rows go, ${kept.toLocaleString()} stay.`;

    return (
        <Dialog open onOpenChange={onClose}>
            <DialogOverlay />
            <DialogContent containerClassName="w-[95%]" className="max-h-[90vh]">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2"><ListFilter size={20} /> Filter rows</DialogTitle>
                    <DialogDescription>For test orders, totals in the file and other rows that do not belong. Your file stays as it is, and removing the step brings the rows back.</DialogDescription>
                </DialogHeader>
                <div className="p-4 md:p-6 space-y-4 overflow-y-auto">
                    <SegmentedControl isWide label="What to do" options={MODES} value={mode} onChange={setMode} />
                    <label className="block space-y-1 text-sm font-medium">
                        <span>where</span>
                        <select
                            aria-label="Field" value={name} className={inputClasses}
                            onChange={e => {
                                const next = availableFields.find(candidate => candidate.name === e.target.value)!;
                                setName(next.name);
                                if (next.type !== field.type) setConfig({ condition: firstCondition(next.type), values: [] });
                                else setConfig(current => ({ ...current, values: [] }));
                            }}
                        >
                            {availableFields.map(({ name: option, simpleName }) => <option key={option} value={option}>{simpleName}</option>)}
                        </select>
                    </label>
                    <FilterInput pill={pill} config={config} onChange={setConfig} options={options} />
                </div>
                <DialogFooter className="gap-2 sm:items-center">
                    <p role="status" className="text-sm text-muted-foreground tabular-nums sm:mr-auto">{message}</p>
                    <Button variant="outline" onClick={onClose}>Cancel</Button>
                    <Button disabled={!isReady || removesAll || counted !== payload} onClick={() => { onClose(); onConfirm(payload); }}>Add step</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};
