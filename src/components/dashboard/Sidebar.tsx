import { useMemo, ReactNode, FC } from 'react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { Plus, Database, Home, BookOpen, Settings, MessageSquare, BrainCircuit, Lightbulb, ChevronsUpDown, LogOut, ShieldCheck, BarChart3, CircleHelp, Moon, Sun } from 'lucide-react';
import { Button } from '../ui/Button';
import { Tooltip } from '../ui/Tooltip';
import { Avatar } from '../ui/Avatar';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from '../ui/DropdownMenu';
import { cn } from '../ui/utils';
import { motion, AnimatePresence } from 'motion/react';
import { Sidebar, SidebarHeader, SidebarContent, SidebarCollapseButton, useSidebar, SidebarFooter } from '../ui/sidebar.tsx';
import { FirstSteps } from './FirstSteps';
import { PageMenuItem } from './SidebarPanels';
import { DATA_VIEWS } from '../common/DataHeader';
import { revealTheme } from '../../utils/viewTransition';
import { CurrentView } from '../../utils/types';
import { useAuth } from '../../contexts/AuthProvider';

// FIX: Add aliasing for motion components to fix TypeScript errors.
const MotionSpan = motion.span;

const WorkspaceSwitcher: FC = () => {
    const { user } = useAuth();
    const { workspaces, activePage, setView, signOut, themeConfig, toggleThemeMode } = useDashboard();
    const { isCollapsed, setMobileOpen } = useSidebar();

    const activeWorkspace = useMemo(() => {
        return workspaces.find(ws => ws.pages.some(p => p.id === activePage?.id)) ?? workspaces[0];
    }, [workspaces, activePage]);

    if (isCollapsed) {
        return (
            <div className="w-full">
                <Tooltip content={user?.name || 'Profile'} placement="right">
                    <div className="flex justify-center"><Avatar initials={user?.initials || 'P'} className="h-10 w-10 rounded-lg bg-secondary text-secondary-foreground" /></div>
                </Tooltip>
            </div>
        );
    }
    
    return (
        <DropdownMenu modal={false}>
            <DropdownMenuTrigger className="w-full flex items-center gap-2 p-2 rounded-lg hover:bg-accent text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
                <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center text-primary"><BarChart3 size={22} aria-hidden /></span>
                <span className="flex-grow truncate">
                    <span className="block font-semibold text-sm text-foreground truncate">{activeWorkspace?.name || 'My workspace'}</span>
                    <span className="block text-xs text-muted-foreground truncate">{user?.name || '...'}</span>
                </span>
                <ChevronsUpDown size={16} className="text-muted-foreground flex-shrink-0" />
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-[260px]">
                <div className="px-2 py-1">
                    <p className="truncate text-sm font-semibold">{user?.name}</p>
                    {user?.email && <p className="truncate text-xs text-muted-foreground">{user.email}</p>}
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => { setView('settings'); setMobileOpen(false); }}><Settings size={16} /> Settings</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuRadioGroup aria-label="Theme" value={themeConfig.mode} onValueChange={() => void revealTheme(toggleThemeMode)}>
                    {/* It stays open, to see both */}
                    <DropdownMenuRadioItem value="light" onSelect={event => event.preventDefault()} className="gap-2"><Sun size={16} /> Light mode</DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="dark" onSelect={event => event.preventDefault()} className="gap-2"><Moon size={16} /> Dark mode</DropdownMenuRadioItem>
                </DropdownMenuRadioGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => void signOut()}><LogOut size={16} /> {user?.kind === 'guest' ? 'Leave the trial' : 'Sign out'}</DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
};

const NavItem: FC<{ icon: ReactNode; label: string; isActive?: boolean; disabled?: boolean; onClick: () => void; }> = ({ icon, label, isActive = false, disabled, onClick }) => {
    const { isCollapsed } = useSidebar();

    const content = (
         <button
            onClick={onClick}
            disabled={disabled}
            data-help={label}
            aria-label={isCollapsed ? label : undefined}
            aria-current={isActive ? 'page' : undefined}
            className={cn(
                "w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors",
                isActive 
                    ? "text-foreground bg-accent" 
                    : "text-muted-foreground hover:bg-accent/50 hover:text-foreground",
                isCollapsed ? "justify-center" : "justify-start",
            )}
        >
            <span className={cn('flex w-5 flex-shrink-0 justify-center', isActive && 'text-primary')}>
                {icon}
            </span>
            <AnimatePresence>
                {!isCollapsed && (
                    <MotionSpan
                        initial={{ opacity: 0, width: 0 }}
                        animate={{ opacity: 1, width: 'auto', transition: { delay: 0.1, duration: 0.2 } }}
                        exit={{ opacity: 0, width: 0, transition: { duration: 0.1 } }}
                        className="truncate"
                    >
                        {label}
                    </MotionSpan>
                )}
            </AnimatePresence>
        </button>
    );

    if (isCollapsed) {
        return <Tooltip content={label} placement="right">{content}</Tooltip>;
    }

    return content;
};

/** A group of one needs no heading that says the same word again. */
const Group: FC<{ title?: string; children: ReactNode }> = ({ title, children }) => {
    const { isCollapsed } = useSidebar();
    return (
        <div className="space-y-0.5 px-1 pb-2">
            {title && !isCollapsed && <h2 className="px-3 pb-1 pt-3 text-xs font-medium text-muted-foreground">{title}</h2>}
            {children}
        </div>
    );
};

const SidebarInternalContent: FC = () => {
    const { 
        setView, 
        currentView,
        dataSources, 
        addPage,
        activePage,
        setActivePageId,
        workspaces,
        openChatModal,
        openAddDataSourceModal,
        isAiReady,
        signOut,
        toggleHelpMode,
    } = useDashboard();
    const { user } = useAuth();
    const { isCollapsed, isMobile, setMobileOpen, dismissMobile } = useSidebar();
    
    const activeWorkspace = useMemo(() => {
        return workspaces.find(ws => ws.pages.some(p => p.id === activePage?.id)) ?? workspaces[0];
    }, [workspaces, activePage]);


    const handleNavigation = (view: CurrentView, options?: any) => {
        // Clear activePage when navigating away from dashboard views
        if (view !== 'dashboard') {
            setActivePageId(null);
        }
        setView(view, options);
        setMobileOpen(false);
    };
    
    const handleHomeNavigation = () => {
        setActivePageId(null);
        setView('dashboard');
        setMobileOpen(false);
    };

    // On a phone the menu covers what was just opened
    const closing = (action: () => void) => () => {
        action();
        setMobileOpen(false);
    };

    return (
        <>
            <SidebarHeader className={cn("p-3 gap-2", isCollapsed && "flex-col")}>
                <div className="flex-1 min-w-0"><WorkspaceSwitcher /></div>
                <SidebarCollapseButton />
            </SidebarHeader>
            
            <SidebarContent role="navigation" aria-label="Main" className="p-2">
                <Group title="Pages">
                    <NavItem icon={<Home size={18} />} label="All pages" onClick={handleHomeNavigation} isActive={currentView === 'dashboard' && !activePage} />
                    {activeWorkspace?.pages.map(p => <PageMenuItem key={p.id} page={p} onNavigate={() => setMobileOpen(false)} />)}
                    <NavItem icon={<Plus size={18} />} label="New page" onClick={closing(addPage)} />
                </Group>
                <Group>
                    <NavItem icon={<Database size={18} />} label="Data" onClick={() => handleNavigation('datasources')} isActive={DATA_VIEWS.includes(currentView)} />
                </Group>
                <Group title="Analyze">
                    <NavItem icon={<Lightbulb size={18} />} label="Find what changed" onClick={() => handleNavigation('insightHub')} isActive={currentView === 'insightHub'} />
                    <NavItem icon={<BrainCircuit size={18} />} label="Predict" onClick={() => handleNavigation('predictive')} disabled={dataSources.size === 0} isActive={currentView === 'predictive'} />
                    {user?.kind !== 'guest' && <NavItem icon={<MessageSquare size={18} />} label={isAiReady ? 'Ask AI' : 'Connect AI'} onClick={isAiReady ? closing(openChatModal) : () => handleNavigation('settings', { tab: 'ai' })} />}
                </Group>
                <Group title="Present">
                    <NavItem icon={<BookOpen size={18} />} label="Stories" onClick={() => handleNavigation('stories')} disabled={dataSources.size === 0} isActive={currentView === 'stories'} />
                </Group>
                <Group>
                    {/* On a phone this button goes away with the menu, so the focus goes back to the one that opened it */}
                    <NavItem icon={<CircleHelp size={18} />} label="Help" onClick={() => { if (isMobile) dismissMobile(); toggleHelpMode(); }} />
                </Group>
                {user?.role === 'ADMIN' && (
                    <Group>
                        <NavItem icon={<ShieldCheck size={18} />} label="Admin" onClick={() => handleNavigation('admin')} isActive={currentView === 'admin'} />
                    </Group>
                )}
            </SidebarContent>

            <SidebarFooter className="p-4">
                {user?.kind === 'guest' && !isCollapsed && (
                    <div className="mb-3 text-[13px]">
                        <p className="text-muted-foreground">Your work is only in this browser.</p>
                        <button onClick={() => void signOut('signup')} className="mt-0.5 text-left font-medium text-primary hover:underline">Create an account to keep it</button>
                    </div>
                )}
                <FirstSteps />
                <Button onClick={closing(openAddDataSourceModal)} aria-label="Add data" variant="secondary" className="w-full">
                    <Plus /> {!isCollapsed && <span className="truncate">Add data</span>}
                </Button>
            </SidebarFooter>
        </>
    );
};

export const AppSidebar: FC = () => {
    return (
        <Sidebar id="app-sidebar">
            <SidebarInternalContent />
        </Sidebar>
    );
};