import { FC, useMemo, useState } from 'react';
import { ArrowLeft, Info, Link, Plus, Trash2, TriangleAlert } from 'lucide-react';
import { areLinked, measureJoin } from '../../utils/dataProcessing/blending';
import { DataSource, Relationship } from '../../utils/types';
import { Button } from '../ui/Button';
import { cn, inputClasses } from '../ui/utils';

type NewJoin = Omit<Relationship, 'id'>;

const fieldNames = (source: DataSource | undefined) => (source ? [...source.fields.dimensions, ...source.fields.measures].map(field => field.simpleName) : []);

/** What the join does to the rows. */
const JoinFactsView: FC<{ a: DataSource; b: DataSource; join: NewJoin }> = ({ a, b, join }) => {
    const { fieldA, fieldB, type } = join;
    const facts = useMemo(() => measureJoin(a, b, { fieldA, fieldB, type }), [a, b, fieldA, fieldB, type]);
    const repeated = [facts.repeatsA && a.name, facts.repeatsB && b.name].filter(Boolean);
    const isUnmatched = facts.rows === 0 || facts.matchedA === 0;
    const message = isUnmatched
        ? 'No values match. Pick fields that hold the same values, written the same way.'
        : repeated.length > 0 && `One row of ${repeated.join(' or ')} can match several rows. It counts once in a total and once in each group it belongs to, so groups can add up to more than the total.`;
    return (
        <div className="space-y-2 text-sm" role="status">
            <ul className="text-muted-foreground tabular-nums">
                <li>{facts.matchedA.toLocaleString()} of {a.data.length.toLocaleString()} rows in {a.name} have a match</li>
                <li>{facts.matchedB.toLocaleString()} of {b.data.length.toLocaleString()} rows in {b.name} have a match</li>
                <li>Together: {facts.rows.toLocaleString()} rows</li>
            </ul>
            {message && <p className="flex gap-2 rounded-lg border border-border bg-secondary p-3 text-foreground">{isUnmatched ? <TriangleAlert size={16} className="mt-0.5 flex-shrink-0 text-amber-600 dark:text-amber-400" /> : <Info size={16} className="mt-0.5 flex-shrink-0 text-muted-foreground" />}{message}</p>}
        </div>
    );
};

const TypeSelect: FC<{ value: Relationship['type']; a: string; b: string; onChange: (type: Relationship['type']) => void }> = ({ value, a, b, onChange }) => (
    <label className="block text-sm font-medium space-y-1">
        <span>Keep</span>
        <select value={value} onChange={e => onChange(e.target.value as Relationship['type'])} className={inputClasses}>
            <option value="inner">Only rows that match (inner)</option>
            <option value="left">All rows of {a} (left)</option>
            <option value="right">All rows of {b} (right)</option>
            <option value="full">All rows of both (full)</option>
        </select>
    </label>
);

/** Adds a join without dragging, which touch screens and keyboards cannot do. */
const NewJoinForm: FC<{ sources: DataSource[]; relationships: Relationship[]; onAdd: (join: NewJoin) => void; onCancel?: () => void }> = ({ sources, relationships, onAdd, onCancel }) => {
    const [first, setFirst] = useState(sources[0].id);
    const partners = sources.filter(source => source.id !== first && !areLinked(relationships, first, source.id));
    const [second, setSecond] = useState('');
    const a = sources.find(source => source.id === first)!;
    const b = partners.find(source => source.id === second) ?? partners[0];
    const [picked, setPicked] = useState<{ key: string; fieldA: string; fieldB: string } | null>(null);
    const [type, setType] = useState<Relationship['type']>('inner');

    const key = `${first} ${b?.id}`;
    const inB = fieldNames(b);
    // Fields with the same name are the best first guess
    const shared = fieldNames(a).find(name => inB.includes(name));
    const { fieldA, fieldB } = picked?.key === key ? picked : { fieldA: shared ?? fieldNames(a)[0], fieldB: shared ?? inB[0] };

    const select = (label: string, value: string, options: { id: string; name: string }[], onChange: (value: string) => void) => (
        <label className="block text-sm font-medium space-y-1 min-w-0">
            <span>{label}</span>
            <select value={value} onChange={e => onChange(e.target.value)} className={inputClasses}>
                {options.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
        </label>
    );
    const asOptions = (names: string[]) => names.map(name => ({ id: name, name }));

    return (
        <div className="space-y-4">
            {select('First source', first, sources, id => { setFirst(id); setSecond(''); })}
            {b ? (
                <>
                    {select('Second source', b.id, partners, setSecond)}
                    <div className="grid grid-cols-2 gap-3">
                        {select('Field in first', fieldA, asOptions(fieldNames(a)), name => setPicked({ key, fieldA: name, fieldB }))}
                        {select('Field in second', fieldB, asOptions(inB), name => setPicked({ key, fieldA, fieldB: name }))}
                    </div>
                    <TypeSelect value={type} a={a.name} b={b.name} onChange={setType} />
                    <JoinFactsView a={a} b={b} join={{ sourceAId: a.id, sourceBId: b.id, fieldA, fieldB, type }} />
                </>
            ) : <p className="text-sm text-muted-foreground">{a.name} is joined with every other source already.</p>}
            <div className="flex gap-2">
                {onCancel && <Button variant="outline" onClick={onCancel}>Cancel</Button>}
                <Button className="flex-1" disabled={!b} onClick={() => onAdd({ sourceAId: a.id, fieldA, sourceBId: b.id, fieldB, type })}><Link size={16} /> Join</Button>
            </div>
        </div>
    );
};

export const JoinPanel: FC<{
    sources: Map<string, DataSource>;
    relationships: Relationship[];
    selected: Relationship | undefined;
    onSelect: (id: string | null) => void;
    onAdd: (join: NewJoin) => void;
    onUpdate: (id: string, updates: Partial<Relationship>) => void;
    onRemove: (join: Relationship) => void;
    className?: string;
}> = ({ sources, relationships, selected, onSelect, onAdd, onUpdate, onRemove, className }) => {
    const [isAdding, setIsAdding] = useState(false);
    const all = Array.from(sources.values());
    // A join can outlive its source for a moment while things load
    const joins = relationships.filter(join => sources.has(join.sourceAId) && sources.has(join.sourceBId));
    const isFormOpen = all.length > 1 && (isAdding || joins.length === 0);
    const a = selected && sources.get(selected.sourceAId);
    const b = selected && sources.get(selected.sourceBId);

    const content = () => {
        if (selected && a && b) {
            const isMissing = !fieldNames(a).includes(selected.fieldA) || !fieldNames(b).includes(selected.fieldB);
            return (
                <>
                    <Button variant="ghost" size="sm" className="-ml-2" onClick={() => onSelect(null)}><ArrowLeft size={16} /> All joins</Button>
                    <dl className="rounded-lg border border-border divide-y divide-border text-sm">
                        {[[a.name, selected.fieldA], [b.name, selected.fieldB]].map(([source, field], i) => (
                            <div key={i} className="p-3"><dt className="text-muted-foreground truncate">{source}</dt><dd className="font-semibold truncate">{field}</dd></div>
                        ))}
                    </dl>
                    <TypeSelect value={selected.type} a={a.name} b={b.name} onChange={type => onUpdate(selected.id, { type })} />
                    {isMissing ? <p className="text-sm text-destructive">A field of this join is gone, so the sources are not joined. Remove it and join on another field.</p> : <JoinFactsView a={a} b={b} join={selected} />}
                    <Button variant="outline" className="w-full text-destructive" onClick={() => onRemove(selected)}><Trash2 size={16} /> Remove join</Button>
                </>
            );
        }
        if (all.length < 2) return <p className="text-sm text-muted-foreground">Add a second source to join it with this one.</p>;
        if (isFormOpen) return <NewJoinForm sources={all} relationships={joins} onCancel={joins.length > 0 ? () => setIsAdding(false) : undefined} onAdd={join => { onAdd(join); setIsAdding(false); }} />;
        return (
            <>
                <ul className="space-y-2">
                    {joins.map(join => (
                        <li key={join.id}>
                            <button onClick={() => onSelect(join.id)} className="w-full text-left p-3 rounded-lg border border-border text-sm hover:bg-accent">
                                <span className="block font-semibold truncate">{sources.get(join.sourceAId)!.name} and {sources.get(join.sourceBId)!.name}</span>
                                <span className="block text-muted-foreground truncate">{join.fieldA === join.fieldB ? `on ${join.fieldA}` : `${join.fieldA} = ${join.fieldB}`}</span>
                            </button>
                        </li>
                    ))}
                </ul>
                <Button variant="outline" className="w-full" onClick={() => setIsAdding(true)}><Plus size={16} /> Add a join</Button>
            </>
        );
    };

    return (
        <aside aria-label="Joins" className={cn('bg-background flex flex-col min-h-0', className)}>
            <h3 className="p-4 border-b border-border text-base font-bold text-foreground">{selected ? 'Join details' : isFormOpen ? 'New join' : 'Joins'}</h3>
            <div className="flex-grow overflow-y-auto p-4 space-y-4">{content()}</div>
        </aside>
    );
};
