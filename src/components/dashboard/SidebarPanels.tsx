import { useRef, useState, FC } from 'react';
import { useFocusBack } from '../../hooks/useLayer';
import { useDashboard } from '../../contexts/DashboardProvider';
import { DashboardPage } from '../../utils/types';
import { MoreVertical, FileText, Pencil, Trash2 } from 'lucide-react';
import { cn } from '../ui/utils';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../ui/DropdownMenu';
import { useSidebar } from '../ui/sidebar';
import { InlineEdit } from '../ui/InlineEdit';

export const PageMenuItem: FC<{ page: DashboardPage; onNavigate?: () => void }> = ({ page, onNavigate }) => {
    const { activePageId, setActivePageId, currentView, setView, removePage, openConfirmationModal, renamePage } = useDashboard();
    const [isEditing, setIsEditing] = useState(false);
    const { isCollapsed } = useSidebar();
    const menuRef = useRef<HTMLButtonElement>(null);
    useFocusBack(isEditing, menuRef);
    const isActive = page.id === activePageId && currentView === 'dashboard';

    const handleSelectPage = () => {
        if (isEditing) return;
        setActivePageId(page.id);
        setView('dashboard');
        onNavigate?.();
    };

    const handleRemove = () => {
        openConfirmationModal({ title: `Delete "${page.name}"?`, message: "The page and its widgets are removed.", onConfirm:() => removePage(page.id) });
    };

    if (isEditing && !isCollapsed) {
        return (
            <div className={cn(
                "w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors relative",
                isActive ? "bg-accent" : "bg-transparent"
            )}>
                 <span className="inline-block w-5 h-5 flex-shrink-0 text-muted-foreground">
                    <FileText size={16} />
                </span>
                <InlineEdit
                    value={page.name}
                    label="Page name"
                    onSave={(newName) => {
                        renamePage(page.id, newName);
                        setIsEditing(false);
                    }}
                    onCancel={() => setIsEditing(false)}
                    className="flex-grow"
                    inputClassName="bg-background border-primary h-6"
                />
            </div>
        );
    }

    return (
        <div className="group relative">
            <button
                onClick={handleSelectPage}
                aria-label={isCollapsed ? page.name : undefined}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                    "w-full flex items-center gap-3 px-3 py-2 no-hover:min-h-10 rounded-lg text-sm font-medium transition-colors relative",
                    isActive 
                        ? "text-foreground bg-accent" 
                        : "text-muted-foreground hover:bg-accent/50 hover:text-foreground",
                    isCollapsed ? "justify-center" : "justify-start pr-9"
                )}
            >
                <span className={cn('flex w-5 flex-shrink-0 justify-center', isActive && 'text-primary')}>
                    <FileText size={16} />
                </span>
                {!isCollapsed && <span className="truncate">{page.name}</span>}
            </button>
            {!isCollapsed && (
                <div className="absolute right-2 top-1/2 -translate-y-1/2 flex">
                    <DropdownMenu>
                        <DropdownMenuTrigger ref={menuRef} aria-label={`Menu for ${page.name}`} className="tap block p-1 rounded opacity-0 group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 no-hover:opacity-100 text-muted-foreground hover:text-foreground"><MoreVertical size={16} /></DropdownMenuTrigger>
                        <DropdownMenuContent side="right" align="start" className="w-40">
                            <DropdownMenuItem onSelect={() => setIsEditing(true)}><Pencil size={14} /> Rename</DropdownMenuItem>
                            <DropdownMenuItem variant="destructive" onSelect={handleRemove}><Trash2 size={14} /> Delete</DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            )}
        </div>
    );
};
