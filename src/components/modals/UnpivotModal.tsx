import { FC, useMemo, useState } from 'react';
import { Rows3 } from 'lucide-react';
import { applyTransformsToData } from '../../utils/dataProcessing/transformations';
import { formatPeriod } from '../../utils/dataProcessing/periods';
import { isBlank } from '../../utils/importData';
import { findPeriodColumns, lacksYear, readPeriod } from '../../utils/periodColumns';
import { FieldType, FilterRowsRequest, TransformationType, UnpivotPayload } from '../../utils/types';
import { Button } from '../ui/Button';
import { Checkbox } from '../ui/Checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogOverlay, DialogTitle } from '../ui/Dialog';
import { ToggleSwitch } from '../ui/ToggleSwitch';
import { inputClasses } from '../ui/utils';

export type UnpivotRequest = Pick<FilterRowsRequest, 'availableFields' | 'rows'> & { onConfirm: (payload: UnpivotPayload) => void };

const MANY_ROWS = 1_000_000;
const freeName = (name: string, taken: string[]): string => (taken.includes(name) ? freeName(`${name} name`, taken) : name);

/** Jan, Feb, Mar as columns become one date column and one number column, which is what charts need. */
export const UnpivotModal: FC<UnpivotRequest & { onClose: () => void }> = ({ availableFields, rows, onConfirm, onClose }) => {
    const names = useMemo(() => availableFields.map(field => field.name), [availableFields]);
    const found = useMemo(() => findPeriodColumns(names), [names]);
    const [columns, setColumns] = useState(found);
    const [nameField, setNameField] = useState(() => freeName(found.length > 0 ? 'Date' : 'Name', names));
    const [valueField, setValueField] = useState(() => freeName('Value', names));
    const [typedYear, setTypedYear] = useState(String(new Date().getFullYear()));
    const [keepEmpty, setKeepEmpty] = useState(false);

    const needsYear = columns.length > 0 && columns.every(lacksYear);
    const year = needsYear ? Number(typedYear) : undefined;
    const arePeriods = columns.length > 0 && columns.every(column => readPeriod(column, year) !== null);
    const isNumber = useMemo(() => {
        const isEmpty = (name: string) => rows.every(row => isBlank(row[name]));
        const filled = availableFields.filter(field => columns.includes(field.name) && (field.type === FieldType.MEASURE || !isEmpty(field.name)));
        return filled.length > 0 && filled.every(field => field.type === FieldType.MEASURE);
    }, [availableFields, rows, columns]);
    const payload = useMemo<UnpivotPayload>(() => ({
        columns, nameField: nameField.trim(), valueField: valueField.trim(), isNumber, keepEmpty,
        ...(arePeriods && { periods: year === undefined ? {} : { year }, takesNew: found.every(column => columns.includes(column)) }),
    }), [columns, nameField, valueField, isNumber, keepEmpty, arePeriods, year, found]);

    // The same code that makes the rows, so the example cannot differ from the result
    const example = useMemo(() => (columns.length < 2 ? [] : applyTransformsToData(rows.slice(0, 1), [{ id: 'example', type: TransformationType.UNPIVOT, payload: { ...payload, nameField: 'name', valueField: 'value' } }], []).slice(0, 3)), [rows, columns, payload]);
    const count = useMemo(() => {
        if (keepEmpty) return rows.length * columns.length;
        let filled = 0;
        for (const row of rows) for (const column of columns) if (!isBlank(row[column])) filled++;
        return filled;
    }, [rows, columns, keepEmpty]);

    const left = names.filter(name => !columns.includes(name));
    const repeated = availableFields.filter(field => field.type === FieldType.MEASURE && !columns.includes(field.name));
    const taken = [nameField.trim(), valueField.trim()].find((name, i, all) => left.includes(name) || columns.includes(name) || all.indexOf(name) !== i);
    const problem = columns.length < 2 ? 'Pick at least two columns.'
        : !nameField.trim() || !valueField.trim() ? 'Give both new columns a name.'
        : taken !== undefined ? `"${taken}" is already in use.`
        : needsYear && !arePeriods ? 'Enter a year, such as 2026.' : '';

    const save = () => {
        if (problem) return;
        onClose();
        onConfirm(payload);
    };

    return (
        <Dialog open onOpenChange={onClose}>
            <DialogOverlay />
            <DialogContent containerClassName="w-[95%]" className="max-h-[90vh]">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2"><Rows3 size={20} /> Columns into rows</DialogTitle>
                    <DialogDescription>For tables with one column per month or year. Charts can then show them over time.</DialogDescription>
                </DialogHeader>
                <div className="space-y-4 overflow-y-auto p-4 md:p-6">
                    <div role="group" aria-label="Columns to turn" className="max-h-48 overflow-y-auto rounded-lg border border-border bg-background p-2">
                        {names.map(name => (
                            <label key={name} className="flex cursor-pointer items-center gap-2 rounded p-1.5 text-sm hover:bg-accent">
                                <Checkbox checked={columns.includes(name)} onCheckedChange={() => setColumns(names.filter(other => columns.includes(other) !== (other === name)))} />
                                <span className="truncate">{name}</span>
                            </label>
                        ))}
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <label className="space-y-1 text-sm font-medium"><span>Column for the names</span><input value={nameField} onChange={e => setNameField(e.target.value)} className={inputClasses} /></label>
                        <label className="space-y-1 text-sm font-medium"><span>Column for the values</span><input value={valueField} onChange={e => setValueField(e.target.value)} className={inputClasses} /></label>
                        {needsYear && <label className="space-y-1 text-sm font-medium"><span>These months are in the year</span><input inputMode="numeric" value={typedYear} onChange={e => setTypedYear(e.target.value)} className={inputClasses} /></label>}
                    </div>
                    {example.length > 0 && !problem && (
                        <table className="w-full text-left text-sm">
                            <caption className="mb-1 text-left font-medium">The first row becomes</caption>
                            <thead><tr>{[left[0], nameField, valueField].filter(Boolean).map(name => <th key={name} scope="col" className="border-b border-border py-1 pr-4 font-normal text-muted-foreground">{name}</th>)}</tr></thead>
                            <tbody>{example.map(row => (
                                <tr key={row.name}>
                                    {left[0] && <td className="max-w-40 truncate py-1 pr-4">{String(row[left[0]] ?? '–')}</td>}
                                    <td className="py-1 pr-4">{arePeriods ? formatPeriod(row.name) : row.name}</td><td className="py-1 tabular-nums">{String(row.value ?? '–')}</td>
                                </tr>
                            ))}</tbody>
                        </table>
                    )}
                    <ToggleSwitch label="Keep empty cells as rows" enabled={keepEmpty} onChange={setKeepEmpty} />
                    {columns.length > 1 && repeated.length > 0 && <p className="text-sm">{repeated.map(field => field.simpleName).slice(0, 3).join(', ')}{repeated.length > 3 ? ' and more' : ''} will be repeated in every new row, so adding {repeated.length === 1 ? 'it' : 'them'} up counts {repeated.length === 1 ? 'it' : 'them'} {columns.length} times.</p>}
                    {count > MANY_ROWS && <p className="text-sm">This makes {count.toLocaleString()} rows. The app gets slow with that many.</p>}
                </div>
                <DialogFooter className="gap-2 sm:items-center">
                    <p role="status" className="text-sm text-muted-foreground sm:mr-auto">{problem || `${rows.length.toLocaleString()} rows become ${count.toLocaleString()}.`}</p>
                    <Button variant="outline" onClick={onClose}>Cancel</Button>
                    <Button onClick={save} disabled={problem !== ''}>Turn into rows</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};
