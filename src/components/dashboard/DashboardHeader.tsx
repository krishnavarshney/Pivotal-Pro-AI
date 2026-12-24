import { FC } from 'react';
import { Search, Undo2, Redo2 } from 'lucide-react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { useSidebar, SidebarTrigger } from '../ui/sidebar';
import { Button } from '../ui/Button';
import { Tooltip } from '../ui/Tooltip';
import { DashboardModeSwitcher } from './DashboardModeSwitcher';
import { BookmarkMenu } from './BookmarkMenu';
import { ActionsPopover } from './ActionsPopover';
import { NotificationBell } from './NotificationBell';
import { UserMenu } from './UserMenu';
import { DatasetSelector } from './DatasetSelector';
import { EditablePageName } from './EditablePageName';

export const DashboardHeader: FC = () => {
    const { openCommandPalette, undo, redo, canUndo, canRedo } = useDashboard();
    const { isMobile } = useSidebar();
    
    return (
        <div className="flex-shrink-0 flex items-center justify-between h-[65px] gap-3 px-4 sm:px-6 border-b border-border/50">
            {/* Left: Page Name + Dataset Selector */}
            <div className="flex items-center gap-3 min-w-0 flex-1">
                {isMobile && <SidebarTrigger className="flex-shrink-0 -ml-2" />}
                <EditablePageName />
                <div className="hidden lg:block flex-shrink-0">
                    <DatasetSelector />
                </div>
            </div>
            
            {/* Center: Command Palette */}
            <div className="hidden md:flex flex-shrink-0">
                <button 
                    onClick={openCommandPalette}
                    className="h-9 px-3 flex items-center gap-2 rounded-lg text-sm text-muted-foreground hover:text-foreground hover:bg-accent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                    <Search size={16} className="flex-shrink-0" />
                    <span className="truncate">Search</span>
                    <kbd className="pointer-events-none select-none font-sans text-xs flex-shrink-0">
                        ⌘K
                    </kbd>
                </button>
            </div>
            
            {/* Right: Action Buttons */}
            <div className="flex items-center justify-end gap-1 flex-shrink-0">
                 <div className="hidden lg:flex items-center gap-1 mr-3">
                    <Tooltip content="Undo">
                        <Button variant="ghost" size="icon" onClick={undo} disabled={!canUndo} aria-label="Undo" className="h-9 w-9">
                            <Undo2 size={16}/>
                        </Button>
                    </Tooltip>
                    <Tooltip content="Redo">
                        <Button variant="ghost" size="icon" onClick={redo} disabled={!canRedo} aria-label="Redo" className="h-9 w-9">
                            <Redo2 size={16}/>
                        </Button>
                    </Tooltip>
                </div>

                <DashboardModeSwitcher />
                <div className="max-sm:hidden"><BookmarkMenu /></div>
                <ActionsPopover />
                <div className="max-sm:hidden"><NotificationBell /></div>
                <div className="ml-2"><UserMenu /></div>
            </div>
        </div>
    );
};
