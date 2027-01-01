import { FC, FormEvent, useMemo, useState } from 'react';
import { v4 as newId } from 'uuid';
import { Pencil, Trash2 } from 'lucide-react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { getPalette } from '../../utils/chartColors';
import { formatPeriod } from '../../utils/dataProcessing/periods';
import { processWidgetData } from '../../utils/dataProcessing/widgetProcessor';
import { canHaveNotes, findColourParts, findPlace } from '../../utils/markUp';
import { FieldType, MarkUpRequest } from '../../utils/types';
import { Button } from '../ui/Button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogOverlay, DialogTitle } from '../ui/Dialog';
import { cn, inputClasses } from '../ui/utils';

const MAX_LENGTH = 200;

/** Notes on a date or a bar, and colours. Each change is saved at once, and can be undone like any other. */
export const MarkUpModal: FC<{ request: MarkUpRequest; onClose: () => void }> = ({ request, onClose }) => {
    const { widgets, saveWidget, getWidgetDataset, globalFilters, crossFilter, controlFilters, parameters, themeConfig } = useDashboard();
    const widget = widgets.find(({ id }) => id === request.widgetId);
    const [label, setLabel] = useState(request.label);
    const [part, setPart] = useState(request.colourKey);
    const [text, setText] = useState('');
    const [editedId, setEditedId] = useState<string | null>(null);

    // A new title or note does not change the numbers
    const inputs = JSON.stringify([widget?.chartType, widget?.shelves, widget?.sort, widget?.drillPath]);
    const data = useMemo(() => {
        if (!widget) return null;
        const { rows, dataset } = getWidgetDataset(widget);
        const dates = dataset?.fields.dimensions.filter(field => field.type === FieldType.DATETIME).map(field => field.name);
        const result = processWidgetData(rows, widget, globalFilters, crossFilter, parameters, controlFilters, dates);
        return result.type === 'chart' ? result : null;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [inputs, getWidgetDataset, globalFilters, crossFilter, parameters, controlFilters]);

    const show = (name: string | number, isPeriod = Boolean(data?.hasDates)) => (isPeriod ? formatPeriod(name) : String(name));
    const notes = widget?.notes ?? [];
    const colours = widget?.colours ?? {};
    const parts = widget && data ? findColourParts(widget, data) : [];
    const chosenPart = parts.find(({ key }) => key === part) ?? parts[0];
    const chosenLabel = label ?? (data ? String(data.labels[data.hasDates ? data.labels.length - 1 : 0]) : '');
    const colour = chosenPart && colours[chosenPart.key];

    const setColour = (next?: string) => {
        const { [chosenPart.key]: _old, ...others } = colours;
        saveWidget({ ...widget!, colours: next ? { ...others, [chosenPart.key]: next } : others });
    };
    const saveNote = (e: FormEvent) => {
        e.preventDefault();
        if (!text.trim()) return;
        const note = { id: editedId ?? newId(), label: chosenLabel, text: text.trim() };
        saveWidget({ ...widget!, notes: editedId ? notes.map(other => (other.id === editedId ? note : other)) : [...notes, note] });
        setText('');
        setEditedId(null);
    };

    return (
        <Dialog open onOpenChange={onClose}>
            <DialogOverlay />
            <DialogContent containerClassName="w-[95%]" className="max-h-[90vh]">
                <DialogHeader>
                    <DialogTitle>Notes and colours</DialogTitle>
                    <DialogDescription>{widget?.title}</DialogDescription>
                </DialogHeader>
                <div className="space-y-6 overflow-y-auto p-4 md:p-6">
                    {!widget || !data || data.labels.length === 0 ? <p className="text-sm">This chart has no data at the moment.</p> : <>
                        {canHaveNotes(widget) && (
                            <form onSubmit={saveNote} className="space-y-3">
                                <h3 className="font-semibold">Notes</h3>
                                {notes.length > 0 && (
                                    <ul className="divide-y divide-border rounded-lg border border-border">
                                        {notes.map(note => (
                                            <li key={note.id} className={cn('flex items-center gap-1 py-1 pl-3 pr-1 text-sm', note.id === editedId && 'bg-accent')}>
                                                <span className="min-w-0 flex-1 break-words"><strong>{show(note.label)}</strong> {note.text}{findPlace(note.label, data) < 0 && <span className="block text-xs text-muted-foreground">Not on the chart at the moment.</span>}</span>
                                                <Button type="button" variant="ghost" size="icon" className="h-8 w-8" aria-label={`Edit note: ${note.text}`} onClick={() => { setEditedId(note.id); setText(note.text); setLabel(note.label); }}><Pencil size={14} /></Button>
                                                <Button type="button" variant="ghost" size="icon" className="h-8 w-8" aria-label={`Delete note: ${note.text}`} onClick={() => { saveWidget({ ...widget, notes: notes.filter(({ id }) => id !== note.id) }); if (editedId === note.id) { setEditedId(null); setText(''); } }}><Trash2 size={14} /></Button>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                                <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
                                    <label className="space-y-1 text-sm"><span>Where</span>
                                        <select value={chosenLabel} onChange={e => setLabel(e.target.value)} className={inputClasses}>
                                            {!data.labels.some(name => String(name) === chosenLabel) && <option value={chosenLabel}>{show(chosenLabel)}</option>}
                                            {data.labels.map((name, i) => i !== data.restIndex && <option key={String(name)} value={String(name)}>{show(name)}</option>)}
                                        </select>
                                    </label>
                                    <label className="space-y-1 text-sm"><span>What happened</span>
                                        <input value={text} maxLength={MAX_LENGTH} onChange={e => setText(e.target.value)} placeholder="Price increase" className={inputClasses} />
                                    </label>
                                </div>
                                <Button type="submit" size="sm" disabled={!text.trim()}>{editedId ? 'Save note' : 'Add note'}</Button>
                            </form>
                        )}
                        {chosenPart && (
                            <section className="space-y-3">
                                <h3 className="font-semibold">Colours</h3>
                                <label className="block space-y-1 text-sm"><span>What to colour</span>
                                    <select value={chosenPart.key} onChange={e => setPart(e.target.value)} className={inputClasses}>
                                        {parts.map(({ key, name, isPeriod }) => <option key={key} value={key}>{show(name, Boolean(isPeriod))}</option>)}
                                    </select>
                                </label>
                                <div role="group" aria-label="Colour" className="flex flex-wrap items-center gap-2">
                                    {getPalette(widget.colorPalette, themeConfig).map((option, i) => (
                                        <button key={option} type="button" aria-label={`Colour ${i + 1}`} aria-pressed={colour === option} onClick={() => setColour(option)} style={{ backgroundColor: option }} className={cn('h-8 w-8 rounded-full', colour === option && 'ring-2 ring-foreground ring-offset-2 ring-offset-card')} />
                                    ))}
                                    <input type="color" aria-label="Another colour" value={colour ?? '#888888'} onChange={e => setColour(e.target.value)} className="h-8 w-10 cursor-pointer rounded border border-border bg-transparent" />
                                    <Button type="button" variant="ghost" size="sm" disabled={!colour} onClick={() => setColour()}>As before</Button>
                                </div>
                            </section>
                        )}
                    </>}
                </div>
            </DialogContent>
        </Dialog>
    );
};
