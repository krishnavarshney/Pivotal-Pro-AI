import { FC, useMemo, useRef, useState } from 'react';
import { FileUp } from 'lucide-react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { ImportedTable } from '../../utils/importData';
import { openFile } from '../../utils/openFile';
import { DataSource } from '../../utils/types';
import { planUpdate, UpdateMode } from '../../utils/updateData';
import { useFileTarget } from '../../hooks/useFileDrop';
import { Button } from '../ui/Button';
import { Checkbox } from '../ui/Checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogOverlay, DialogTitle } from '../ui/Dialog';
import { segmentClasses } from '../ui/utils';
import { DATA_FILES } from './FileDrop';

const MODES: [UpdateMode, string][] = [['replace', 'Replace all rows'], ['append', 'Add rows']];

const UpdateDialog: FC<{ source: DataSource; onClose: () => void }> = ({ source, onClose }) => {
    const { updateDataSource, describeLossWithFields } = useDashboard();
    const [file, setFile] = useState<(ImportedTable & { name: string }) | null>(null);
    const [mode, setMode] = useState<UpdateMode>('replace');
    const [skipRepeated, setSkipRepeated] = useState(true);
    const [dayFirst, setDayFirst] = useState<boolean>();
    const [busy, setBusy] = useState<'reading' | 'saving' | null>(null);
    const [error, setError] = useState('');
    const input = useRef<HTMLInputElement>(null);

    const plan = useMemo(() => file && planUpdate(source, file, mode, { skipRepeated, dayFirst }), [source, file, mode, skipRepeated, dayFirst]);
    const loss = plan && !plan.problem ? describeLossWithFields(source.id, plan.table.fields) : '';

    const choose = async (chosen: File | undefined) => {
        if (!chosen) return;
        setBusy('reading');
        setError('');
        try {
            setFile({ ...(await openFile(chosen)), name: chosen.name });
            setDayFirst(undefined);
        } catch (reason) {
            setFile(null);
            setError((reason as Error).message);
        }
        setBusy(null);
    };
    useFileTarget({ label: `Drop to update ${source.name}`, isDialog: true, onFile: chosen => { if (!busy) void choose(chosen); } });
    const save = async () => {
        if (!plan) return;
        setBusy('saving');
        setError('');
        try {
            await updateDataSource(source.id, plan.table);
            onClose();
        } catch (reason) {
            setError(`Nothing was changed. ${(reason as Error).message}`);
            setBusy(null);
        }
    };

    const before = source.data.length;
    const after = plan?.table.rows.length ?? 0;
    const needsAnswer = plan?.unclearDate && dayFirst === undefined;
    const addsNothing = mode === 'append' && plan?.fromFile === 0;
    const warnings = plan && !plan.problem ? [
        ...(file?.warning ? [file.warning] : []),
        ...(mode === 'replace' && after < before / 2 ? [`This removes ${(before - after).toLocaleString()} rows. Choose "Add rows" if the file only has the new ones.`] : []),
        ...(plan.missing.length > 0 ? [mode === 'replace'
            ? `Not in this file, so it will be gone: ${plan.missing.join(', ')}.${loss ? ` ${loss}` : ''}`
            : `Not in this file, so it stays empty in the added rows: ${plan.missing.join(', ')}.`] : []),
        ...plan.notes,
    ] : [];

    return (
        <Dialog open onOpenChange={open => { if (!open && busy !== 'saving') onClose(); }}>
            <DialogOverlay />
            <DialogContent containerClassName="w-[95%] max-w-xl" className="max-h-[85dvh]">
                <DialogHeader>
                    <DialogTitle>Update {source.name}</DialogTitle>
                    <DialogDescription>Your pages, joins and cleaning steps stay. Columns are matched by name.</DialogDescription>
                </DialogHeader>
                <div className="space-y-4 overflow-y-auto p-4 md:p-6">
                    <div role="group" aria-label="What to do with the file" className="flex gap-2 rounded-lg bg-secondary p-1">
                        {MODES.map(([value, label]) => <button key={value} aria-pressed={mode === value} onClick={() => setMode(value)} className={segmentClasses(mode === value)}>{label}</button>)}
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                        <Button variant="outline" onClick={() => input.current!.click()} disabled={busy !== null}><FileUp size={16} /> {file ? 'Choose another file' : 'Choose a file'}</Button>
                        <span className="min-w-0 truncate text-sm text-muted-foreground">{busy === 'reading' ? 'Reading the file...' : file?.name ?? 'or drop one here. CSV, TSV, Excel or JSON'}</span>
                        <input ref={input} type="file" aria-label="File with the new rows" accept={DATA_FILES} className="hidden" onChange={event => { void choose(event.target.files?.[0]); event.target.value = ''; }} />
                    </div>
                    {plan && !plan.problem && (
                        <dl className="grid grid-cols-3 gap-3 rounded-lg border border-border p-3 text-sm">
                            {[['Rows now', before], [mode === 'append' ? 'Added' : 'In the file', plan.fromFile], ['Rows after', after]].map(([label, value]) => (
                                <div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="text-lg font-semibold tabular-nums">{value.toLocaleString()}</dd></div>
                            ))}
                        </dl>
                    )}
                    {plan?.unclearDate && (
                        <fieldset className="space-y-2 text-sm">
                            <legend className="font-medium">How should {plan.unclearDate.example} in {plan.unclearDate.field} be read?</legend>
                            <div className="flex gap-4">
                                {([[true, 'Day first'], [false, 'Month first']] as const).map(([value, label]) => (
                                    <label key={label} className="flex items-center gap-2"><input type="radio" name="day-first" checked={dayFirst === value} onChange={() => setDayFirst(value)} className="accent-primary" /> {label}</label>
                                ))}
                            </div>
                        </fieldset>
                    )}
                    {plan && !plan.problem && plan.repeated > 0 && (
                        <div className="space-y-2 text-sm">
                            <p role="status">{plan.repeated === file!.rows.length ? `All ${plan.repeated.toLocaleString()} rows of this file are already there.` : `${plan.repeated.toLocaleString()} of ${file!.rows.length.toLocaleString()} rows are already there.`}</p>
                            <label className="flex items-center gap-2"><Checkbox checked={skipRepeated} onCheckedChange={checked => setSkipRepeated(checked === true)} /> Leave them out</label>
                        </div>
                    )}
                    {warnings.length > 0 && <ul className="list-disc space-y-1 pl-5 text-sm">{warnings.map(warning => <li key={warning}>{warning}</li>)}</ul>}
                    {plan && !plan.problem && plan.added.length > 0 && <p className="text-sm text-muted-foreground">New {plan.added.length === 1 ? 'column' : 'columns'}: {plan.added.join(', ')}.</p>}
                    {(plan?.problem || error) && <p role="alert" className="text-sm text-destructive">{plan?.problem ?? error}</p>}
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose} disabled={busy === 'saving'}>Cancel</Button>
                    <Button onClick={() => void save()} disabled={!plan || Boolean(plan.problem) || needsAnswer || addsNothing || busy !== null}>{busy === 'saving' ? 'Saving...' : mode === 'append' ? 'Add rows' : 'Replace rows'}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};

/** A connected address refreshes itself, and would drop rows added by hand. */
export const UpdateSourceButton: FC<{ source: DataSource }> = ({ source }) => {
    const [isOpen, setIsOpen] = useState(false);
    if (source.type === 'api') return null;
    return <>
        <Button variant="outline" size="sm" aria-label={`Update ${source.name}`} onClick={() => setIsOpen(true)}>Update file</Button>
        {isOpen && <UpdateDialog source={source} onClose={() => setIsOpen(false)} />}
    </>;
};
