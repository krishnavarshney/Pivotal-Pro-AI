import { FC, useState } from 'react';
import { Bookmark, Download, RefreshCw, Trash2, Upload } from 'lucide-react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { pickFile } from '../../utils/download';
import { EmptyState } from '../arc/EmptyState';
import { Button } from '../ui/Button';
import { Popover } from '../ui/Popover';

const iconButton = 'flex items-center justify-center rounded p-1.5 no-hover:min-w-10 text-muted-foreground opacity-0 hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100 no-hover:opacity-100';

/** A view is a name for the filters of a page, as they were at one moment. */
export const BookmarkMenu: FC = () => {
    const { activePage, addBookmark, applyBookmark, updateBookmark, removeBookmark, exportViews, openWorkFile, openInputModal } = useDashboard();
    const [isOpen, setIsOpen] = useState(false);
    if (!activePage) return null;

    const views = activePage.bookmarks || [];
    const save = () => openInputModal({ title: 'Save this view', inputLabel: 'Name', initialValue: `View ${views.length + 1}`, onConfirm: addBookmark });

    return (
        <Popover
            isOpen={isOpen}
            onClose={() => setIsOpen(false)}
            trigger={
                <Button data-help="views" variant="ghost" size="icon" onClick={() => setIsOpen(true)} aria-label="Open views menu" className="h-9 w-9">
                    <Bookmark size={16} />
                </Button>
            }
            contentClassName="w-72 p-2"
        >
            {({ close }) => (
                <>
                    <div className="max-h-64 overflow-y-auto">
                        {views.map(view => (
                            <div key={view.id} className="group flex items-center rounded pr-1 hover:bg-accent">
                                <button onClick={() => { applyBookmark(view); close(); }} className="min-w-0 flex-1 truncate p-2 text-left text-sm font-medium">{view.name}</button>
                                <button onClick={() => { updateBookmark(view); close(); }} className={iconButton} aria-label={`Save the filters of now in ${view.name}`} title="Save the filters of now in this view"><RefreshCw size={14} /></button>
                                <button onClick={() => removeBookmark(view.id)} className={iconButton} aria-label={`Delete view ${view.name}`} title="Delete"><Trash2 size={14} /></button>
                            </div>
                        ))}
                        {views.length === 0 && <EmptyState isSmall title="No views yet">A view keeps the filters as they are now.</EmptyState>}
                    </div>
                    <div className="mt-2 space-y-2 border-t border-border pt-2">
                        <Button size="sm" className="w-full" onClick={save}>Save this view</Button>
                        <div className="grid grid-cols-2 gap-2">
                            <Button size="sm" variant="outline" disabled={views.length === 0} onClick={() => { close(); void exportViews(); }}><Download size={14} /> Export</Button>
                            <Button size="sm" variant="outline" onClick={() => { close(); pickFile(file => void openWorkFile(file)); }}><Upload size={14} /> Import</Button>
                        </div>
                    </div>
                </>
            )}
        </Popover>
    );
};
