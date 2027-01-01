import { FC } from 'react';
import { Moon, Search, Sun, Undo2, Redo2 } from 'lucide-react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { useAuth } from '../../contexts/AuthProvider';
import { useSidebar, SidebarTrigger } from '../ui/sidebar';
import { Kbd, MOD_KEY } from '../ui/Kbd';
import { Button } from '../ui/Button';
import { Tooltip } from '../ui/Tooltip';
import { DashboardModeSwitcher } from './DashboardModeSwitcher';
import { BookmarkMenu } from './BookmarkMenu';
import { ActionsPopover } from './ActionsPopover';
import { NotificationBell } from './NotificationBell';
import { UserMenu } from './UserMenu';
import { DatasetSelector } from './DatasetSelector';
import { EditablePageName } from './EditablePageName';

/** For somebody who opened a shared link. */
const SharedHeader: FC = () => {
    const { activePage, themeConfig, toggleThemeMode } = useDashboard();
    const { sharedPage } = useAuth();
    const savedAt = new Date(sharedPage?.savedAt ?? '');
    return (
        <div className="flex min-h-[65px] items-center justify-between gap-3 border-b border-border/50 px-4 py-2 sm:px-6">
            <div className="min-w-0">
                <h1 className="truncate text-xl font-bold font-display lg:text-2xl">{activePage!.name}</h1>
                {!Number.isNaN(savedAt.getTime()) && <p className="text-xs text-muted-foreground">Shared copy from {savedAt.toLocaleDateString(undefined, { dateStyle: 'long' })}</p>}
            </div>
            <div className="flex flex-shrink-0 items-center gap-2">
                <a href="/" className="text-sm text-primary hover:underline max-sm:hidden">Made with Pivotal Pro</a>
                <Button variant="ghost" size="icon" onClick={toggleThemeMode} aria-label="Switch between light and dark">{themeConfig.mode === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</Button>
            </div>
        </div>
    );
};

const OwnHeader: FC = () => {
    const { openCommandPalette, undo, redo, canUndo, canRedo } = useDashboard();
    const { isMobile } = useSidebar();
    
    return (
        <div className="flex-shrink-0 flex items-center justify-between h-16 gap-3 border-b border-border px-4 sm:px-6">
            {/* Left: Page Name + Dataset Selector */}
            <div className="flex items-center gap-3 min-w-0 flex-1">
                {isMobile && <SidebarTrigger className="flex-shrink-0" />}
                <EditablePageName />
                <div className="hidden lg:block flex-shrink-0">
                    <DatasetSelector />
                </div>
            </div>
            
            {/* Center: Command Palette */}
            <div className="hidden md:flex flex-shrink-0">
                <button 
                    data-help="search"
                    onClick={openCommandPalette}
                    className="h-9 px-3 flex items-center gap-2 rounded-lg text-sm text-muted-foreground hover:text-foreground hover:bg-accent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                    <Search size={16} className="flex-shrink-0" />
                    <span className="truncate">Search</span>
                    <Kbd>{MOD_KEY} K</Kbd>
                </button>
            </div>
            
            {/* Right: Action Buttons */}
            <div className="flex items-center justify-end gap-1 max-sm:gap-0 flex-shrink-0">
                 <div className="hidden lg:flex items-center gap-1 mr-3">
                    <Tooltip content="Undo">
                        <Button data-help="undo" variant="ghost" size="icon" onClick={undo} disabled={!canUndo} aria-label="Undo" className="h-9 w-9">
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
                <BookmarkMenu />
                <ActionsPopover />
                <div className="max-sm:hidden"><NotificationBell /></div>
                <div className="ml-2"><UserMenu /></div>
            </div>
        </div>
    );
};

export const DashboardHeader: FC = () => (useAuth().user?.kind === 'visitor' ? <SharedHeader /> : <OwnHeader />);
