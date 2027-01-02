import { FC, useMemo, useState } from 'react';
import { applyTransformsToData } from '../../utils/dataProcessing/transformations';
import { formatPeriod } from '../../utils/dataProcessing/periods';
import { isBlank } from '../../utils/importData';
import { findPeriodColumns, lacksYear, readPeriod } from '../../utils/periodColumns';
import { FieldType, FilterRowsRequest, TransformationType, UnpivotPayload } from '../../utils/types';
import { Button } from '../ui/Button';
import { Checkbox } from '../ui/Checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogOverlay, DialogTitle } from '../ui/Dialog';
import { ToggleSwitch } from '../ui/ToggleSwitch';
import { Input } from '../ui/Input';
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '../ui/Table';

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
                    <DialogTitle>Columns into rows</DialogTitle>
                    <DialogDescription>For tables with one column per month or year. Charts can then show them over time.</DialogDescription>
                </DialogHeader>
                <div className="space-y-4 overflow-y-auto p-4 md:p-6">
                    <div role="group" aria-label="Columns to turn" className="max-h-48 overflow-y-auto rounded-lg border border-border bg-background p-2">
                        {names.map(name => (
                            <label key={name} className="flex cursor-pointer items-center gap-2 rounded p-1.5 text-sm no-hover:min-h-10 hover:bg-accent">
                                <Checkbox checked={columns.includes(name)} onCheckedChange={() => setColumns(names.filter(other => columns.includes(other) !== (other === name)))} />
                                <span className="truncate">{name}</span>
                            </label>
                        ))}
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <label className="space-y-1 text-sm font-medium"><span>Column for the names</span><Input value={nameField} onChange={e => setNameField(e.target.value)} /></label>
                        <label className="space-y-1 text-sm font-medium"><span>Column for the values</span><Input value={valueField} onChange={e => setValueField(e.target.value)} /></label>
                        {needsYear && <label className="space-y-1 text-sm font-medium"><span>These months are in the year</span><Input inputMode="numeric" value={typedYear} onChange={e => setTypedYear(e.target.value)} /></label>}
                    </div>
                    {example.length > 0 && !problem && (
                        <Table className="w-full text-left text-sm">
                            <TableCaption className="mb-1 mt-0 caption-top text-left font-medium">The first row becomes</TableCaption>
                            <TableHeader><TableRow>{[left[0], nameField, valueField].filter(Boolean).map(name => <TableHead key={name} scope="col" className="h-auto py-1 pl-0 pr-4 font-normal text-muted-foreground">{name}</TableHead>)}</TableRow></TableHeader>
                            <TableBody>{example.map(row => (
                                <TableRow key={row.name}>
                                    {left[0] && <TableCell className="max-w-40 truncate py-1 pl-0 pr-4">{String(row[left[0]] ?? '–')}</TableCell>}
                                    <TableCell className="py-1 pl-0 pr-4">{arePeriods ? formatPeriod(row.name) : row.name}</TableCell><TableCell className="px-0 py-1 tabular-nums">{String(row.value ?? '–')}</TableCell>
                                </TableRow>
                            ))}</TableBody>
                        </Table>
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
