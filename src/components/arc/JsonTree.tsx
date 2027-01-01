import { FC, KeyboardEvent, useMemo, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { JsonPath, JsonRow, listRows, openTo, pathId } from '../../utils/jsonTree';
import { cn } from '../ui/utils';

const MAX_TEXT = 200;

const Value: FC<{ row: JsonRow }> = ({ row: { value, count } }) => {
    if (count !== null) return <span className="text-muted-foreground">{Array.isArray(value) ? `${count.toLocaleString()} ${count === 1 ? 'entry' : 'entries'}` : `${count} ${count === 1 ? 'field' : 'fields'}`}</span>;
    if (typeof value === 'string') return <span title={value.length > 40 ? value.slice(0, 1000) : undefined}>"{value.length > MAX_TEXT ? `${value.slice(0, MAX_TEXT)}…` : value}"</span>;
    return <span className={value === null ? 'text-muted-foreground' : 'text-primary'}>{String(value)}</span>;
};

interface Props {
    label: string;
    value: unknown;
    /** The list that was taken, with a note next to it. */
    taken?: { path: JsonPath; note: string };
}

/** After Arc's JSON viewer (MIT, see LICENSE), without search, copying and a second icon set. Arrow keys move and open, as in any tree. */
export const JsonTree: FC<Props> = ({ label, value, taken }) => {
    const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set(taken ? openTo(taken.path) : ['[]']));
    const [pages, setPages] = useState<Record<string, number>>({});
    const [active, setActive] = useState(taken ? pathId(taken.path) : '[]');
    const tree = useRef<HTMLDivElement>(null);
    const rows = useMemo(() => listRows(value, open, pages), [value, open, pages]);
    const takenId = taken && pathId(taken.path);
    const reachable = rows.some(row => row.id === active) ? active : rows[0].id;

    const press = (row: JsonRow) => {
        setActive(row.id);
        if (row.hidden) {
            const id = pathId(row.path);
            setPages({ ...pages, [id]: (pages[id] ?? 1) + 1 });
        } else if (row.count) {
            const next = new Set(open);
            if (!next.delete(row.id)) next.add(row.id);
            setOpen(next);
        }
    };
    const focus = (index: number) => {
        const row = rows[Math.min(rows.length - 1, Math.max(0, index))];
        setActive(row.id);
        tree.current?.querySelectorAll<HTMLElement>('[role=treeitem]')[rows.indexOf(row)]?.focus();
    };
    const handleKey = (event: KeyboardEvent, row: JsonRow, index: number) => {
        const isInside = row.isOpen || !row.count;
        switch (event.key) {
            case 'ArrowDown': focus(index + 1); break;
            case 'ArrowUp': focus(index - 1); break;
            case 'Home': focus(0); break;
            case 'End': focus(rows.length - 1); break;
            case 'ArrowRight': if (!isInside) press(row); else if (row.isOpen) focus(index + 1); break;
            case 'ArrowLeft': if (row.isOpen) press(row); else if (row.level > 1) focus(rows.slice(0, index).map(other => other.level).lastIndexOf(row.level - 1)); break;
            case 'Enter': case ' ': press(row); break;
            default: return;
        }
        event.preventDefault();
    };

    return (
        <div ref={tree} role="tree" aria-label={label} className="overflow-auto p-2 font-mono text-xs leading-6">
            {rows.map((row, index) => (
                <div
                    key={row.id} role="treeitem" aria-level={row.level} aria-expanded={row.count ? row.isOpen : undefined} aria-selected={row.id === takenId}
                    tabIndex={row.id === reachable ? 0 : -1} onClick={() => press(row)} onKeyDown={event => handleKey(event, row, index)}
                    style={{ paddingLeft: `${(row.level - 1) * 16 + 4}px` }}
                    className={cn('flex min-w-0 items-center gap-1 rounded pr-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring', (row.count || row.hidden) && 'cursor-pointer hover:bg-accent', row.id === takenId && 'bg-primary/10')}
                >
                    <ChevronRight size={14} aria-hidden="true" className={cn('flex-shrink-0 text-muted-foreground transition-transform', row.isOpen && 'rotate-90', !row.count && 'invisible')} />
                    {row.hidden ? <span className="text-primary">Show more, {row.hidden.toLocaleString()} left</span> : (
                        <span className="min-w-0 truncate">
                            <span className="text-muted-foreground">{row.name === null ? 'Answer' : row.name}: </span><Value row={row} />
                        </span>
                    )}
                    {row.id === takenId && <span className="ml-auto flex-shrink-0 pl-2 font-sans font-medium text-primary">{taken!.note}</span>}
                </div>
            ))}
        </div>
    );
};
