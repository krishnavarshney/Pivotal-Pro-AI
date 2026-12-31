import { useState, FC } from 'react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { DashboardPage } from '../../utils/types';
import { MoreVertical, FileText, Pencil, Trash2 } from 'lucide-react';
import { cn } from '../ui/utils';
import { Popover } from '../ui/Popover';
import { useSidebar } from '../ui/sidebar';
import { motion, AnimatePresence } from 'framer-motion';
import { InlineEdit } from '../ui/InlineEdit';

export const PageMenuItem: FC<{ page: DashboardPage; onNavigate?: () => void }> = ({ page, onNavigate }) => {
    const { activePageId, setActivePageId, currentView, setView, removePage, openConfirmationModal, renamePage } = useDashboard();
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const { isCollapsed } = useSidebar();
    const isActive = page.id === activePageId && currentView === 'dashboard';
    const MotionDiv = motion.div as any;

    const handleSelectPage = () => {
        if (isEditing) return;
        setActivePageId(page.id);
        setView('dashboard');
        onNavigate?.();
    };

    const handleRename = () => {
        setIsEditing(true);
        setIsMenuOpen(false);
    };

    const handleRemove = () => {
        openConfirmationModal({ title: `Delete "${page.name}"?`, message: "The page and its widgets are removed.", onConfirm:() => removePage(page.id) });
    };

    if (isEditing && !isCollapsed) {
        return (
            <div className={cn(
                "w-full flex items-center gap-3 px-3 py-1.5 rounded-md text-sm font-medium transition-colors relative",
                isActive ? "bg-accent" : "bg-transparent"
            )}>
                 <span className="inline-block w-5 h-5 flex-shrink-0 text-muted-foreground">
                    <FileText size={16} />
                </span>
                <InlineEdit
                    value={page.name}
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
                    "w-full flex items-center gap-3 px-3 py-1.5 rounded-md text-sm font-medium transition-colors relative",
                    isActive 
                        ? "text-foreground bg-accent" 
                        : "text-muted-foreground hover:bg-accent/50 hover:text-foreground",
                    isCollapsed ? "justify-center" : "justify-start pr-9"
                )}
            >
                <AnimatePresence>
                    {isActive && (
                        <MotionDiv
                            layoutId="sidebar-active-indicator"
                            className="absolute left-0 h-5 w-1 bg-[var(--highlight)] rounded-r-full"
                            initial={false}
                            transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                        />
                    )}
                </AnimatePresence>
                <span className="inline-block w-5 h-5 flex-shrink-0">
                    <FileText size={16} />
                </span>
                {!isCollapsed && <span className="truncate">{page.name}</span>}
            </button>
            {!isCollapsed && (
                <div className="absolute right-2 top-1/2 -translate-y-1/2 flex">
                    <Popover
                        isOpen={isMenuOpen}
                        onClose={() => setIsMenuOpen(false)}
                        trigger={<button onClick={() => setIsMenuOpen(true)} aria-label={`Menu for ${page.name}`} className="block p-1 rounded opacity-0 group-hover:opacity-100 focus-visible:opacity-100 no-hover:opacity-100 text-muted-foreground hover:text-foreground"><MoreVertical size={16} /></button>}
                        placement="right"
                        align="start"
                        contentClassName="w-40 p-1"
                    >
                        {({ close }) => (
                            <div className="flex flex-col gap-1">
                                <button onClick={() => { handleRename(); close(); }} className="w-full text-left p-2 rounded text-sm hover:bg-accent flex items-center gap-2"><Pencil size={14}/>Rename</button>
                                <button onClick={() => { handleRemove(); close(); }} className="w-full text-left p-2 rounded text-sm text-destructive hover:bg-destructive/10 flex items-center gap-2"><Trash2 size={14} />Delete</button>
                            </div>
                        )}
                    </Popover>
                </div>
            )}
        </div>
    );
};
