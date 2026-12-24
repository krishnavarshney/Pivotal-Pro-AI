import { useMemo, useState, FC } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { applyTransformsToData } from '../../utils/dataProcessing/transformations';
import { Field, MergeColumnsPayload, TransformationType } from '../../utils/types';
import { Button } from '../ui/Button';
import { Dialog, DialogOverlay, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '../ui/Dialog';
import { inputClasses } from '../ui/utils';
import { ToggleSwitch } from '../ui/ToggleSwitch';
import { Checkbox } from '../ui/Checkbox';

const SEPARATORS = [{ label: 'Space', value: ' ' }, { label: 'Comma', value: ', ' }, { label: 'Dash', value: '-' }, { label: 'Nothing', value: '' }];
const PREVIEW_ROWS = 3;

export const MergeColumnsModal: FC<{
    onClose: () => void;
    onConfirm: (payload: MergeColumnsPayload) => void;
    availableFields: Field[];
    rows: any[];
    firstField?: string;
}> = ({ onClose, onConfirm, availableFields, rows, firstField }) => {
    const [columns, setColumns] = useState<string[]>(firstField ? [firstField] : []);
    const [typedName, setTypedName] = useState<string | null>(null);
    const [separator, setSeparator] = useState(' ');
    const [deleteOriginals, setDeleteOriginals] = useState(false);

    const name = (typedName ?? columns.join(' ')).trim();
    const problem = columns.length < 2 ? 'Pick at least two columns.'
        : !name ? 'Give the new column a name.'
        : availableFields.some(field => field.name === name) ? `There is already a field called "${name}".` : '';

    // The same code that makes the column, so the preview cannot differ from the result
    const preview = useMemo(() => {
        if (columns.length < 2) return [];
        const payload = { newFieldName: 'preview', columnsToMerge: columns, separator, deleteOriginals: false };
        return applyTransformsToData(rows.slice(0, PREVIEW_ROWS), [{ id: 'preview', type: TransformationType.MERGE_COLUMNS, payload }], []).map(row => row.preview);
    }, [rows, columns, separator]);

    const handleSave = () => {
        if (problem) return;
        onClose();
        onConfirm({ newFieldName: name, columnsToMerge: columns, separator, deleteOriginals });
    };

    return (
        <Dialog open onOpenChange={onClose}>
            <DialogOverlay />
            <DialogContent containerClassName="w-[95%]" className="max-h-[90vh]">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2"><ArrowLeftRight size={20}/> Merge columns</DialogTitle>
                    <DialogDescription>They are joined in the order you pick them. Empty cells are left out.</DialogDescription>
                </DialogHeader>
                <div className="p-4 md:p-6 space-y-4 overflow-y-auto">
                    <div role="group" aria-label="Columns to merge" className="max-h-52 overflow-y-auto border border-border rounded-lg p-2 bg-background">
                        {availableFields.map(field => {
                            const position = columns.indexOf(field.name);
                            return (
                                <label key={field.name} className="flex items-center gap-2 p-1.5 rounded hover:bg-accent cursor-pointer text-sm">
                                    <Checkbox checked={position >= 0} onCheckedChange={() => setColumns(current => (position >= 0 ? current.filter(column => column !== field.name) : [...current, field.name]))} />
                                    <span className="flex-1 truncate">{field.simpleName}</span>
                                    {position >= 0 && <span className="text-xs tabular-nums text-muted-foreground">{position + 1}</span>}
                                </label>
                            );
                        })}
                    </div>
                    <div className="grid sm:grid-cols-2 gap-4">
                        <label className="text-sm font-medium space-y-1">
                            <span>Between them</span>
                            <select value={separator} onChange={e => setSeparator(e.target.value)} className={inputClasses}>
                                {SEPARATORS.map(({ label, value }) => <option key={label} value={value}>{label}</option>)}
                            </select>
                        </label>
                        <label className="text-sm font-medium space-y-1">
                            <span>New column name</span>
                            <input type="text" value={typedName ?? columns.join(' ')} onChange={e => setTypedName(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleSave()} className={inputClasses} />
                        </label>
                    </div>
                    {preview.length > 0 && (
                        <div className="text-sm">
                            <p className="font-medium mb-1">First rows</p>
                            <ul aria-label="Preview" className="rounded-lg border border-border divide-y divide-border">
                                {preview.map((value, i) => <li key={i} className="px-3 py-1.5 truncate">{value ?? '–'}</li>)}
                            </ul>
                        </div>
                    )}
                    <ToggleSwitch label="Remove the original columns" enabled={deleteOriginals} onChange={setDeleteOriginals} />
                </div>
                <DialogFooter className="gap-2 sm:items-center">
                    {problem && <p className="text-sm text-muted-foreground sm:mr-auto">{problem}</p>}
                    <Button variant="outline" onClick={onClose}>Cancel</Button>
                    <Button onClick={handleSave} disabled={problem !== ''}>Merge</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};
