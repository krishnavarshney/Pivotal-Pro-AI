import { useMemo, useState, ReactNode, FC } from 'react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { Plus, Database, Home, BookOpen, Settings, MessageSquare, BrainCircuit, Lightbulb, ChevronsUpDown, LogOut, ShieldCheck } from 'lucide-react';
import { Button } from '../ui/Button';
import { Tooltip } from '../ui/Tooltip';
import { Popover } from '../ui/Popover';
import { cn } from '../ui/utils';
import { motion, AnimatePresence } from 'motion/react';
import { Sidebar, SidebarHeader, SidebarContent, SidebarCollapseButton, useSidebar, SidebarFooter } from '../ui/sidebar.tsx';
import { FirstSteps } from './FirstSteps';
import { PageMenuItem } from './SidebarPanels';
import { DATA_VIEWS } from '../common/DataHeader';
import { ThemeSwitcher } from './ThemeSwitcher';
import { CurrentView } from '../../utils/types';
import { useAuth } from '../../contexts/AuthProvider';

// FIX: Add aliasing for motion components to fix TypeScript errors.
const MotionDiv = motion.div;
const MotionSpan = motion.span;

const WorkspaceSwitcher: FC = () => {
    const { user } = useAuth();
    const { workspaces, activePage, setView, signOut } = useDashboard();
    const { isCollapsed, setMobileOpen } = useSidebar();
    const [isOpen, setIsOpen] = useState(false);

    const activeWorkspace = useMemo(() => {
        return workspaces.find(ws => ws.pages.some(p => p.id === activePage?.id)) ?? workspaces[0];
    }, [workspaces, activePage]);

    if (isCollapsed) {
        return (
            <div className="w-full">
                <Tooltip content={user?.name || 'Profile'} placement="right" align="center">
                    <div className="w-10 h-10 mx-auto bg-secondary rounded-lg flex items-center justify-center font-bold text-secondary-foreground">
                        {user?.initials || 'P'}
                    </div>
                </Tooltip>
            </div>
        );
    }
    
    return (
        <Popover isOpen={isOpen} onClose={() => setIsOpen(false)} trigger={
            <button
                onClick={() => setIsOpen(true)}
                className="w-full flex items-center gap-2 p-2 rounded-lg hover:bg-accent text-left"
            >
                <div className="w-9 h-9 rounded-md bg-secondary flex items-center justify-center font-bold text-secondary-foreground flex-shrink-0">
                    {user?.initials || 'P'}
                </div>
                <div className="flex-grow truncate">
                    <p className="font-semibold text-sm text-foreground truncate">{activeWorkspace?.name || 'My workspace'}</p>
                    <p className="text-xs text-muted-foreground truncate">{user?.name || '...'}</p>
                </div>
                <ChevronsUpDown size={16} className="text-muted-foreground flex-shrink-0" />
            </button>
        } contentClassName="w-[260px] p-2">
            {({ close }) => (
                <div className="space-y-1">
                    <div className="p-2 border-b border-border mb-1">
                        <p className="text-sm font-semibold">{user?.name}</p>
                        {user?.email && <p className="text-xs text-muted-foreground">{user.email}</p>}
                    </div>
                    <button onClick={() => { setView('settings'); close(); setMobileOpen(false); }} className="w-full text-left flex items-center gap-2 p-2 rounded text-sm hover:bg-accent"><Settings size={16} /> Settings</button>
                    <div className="p-2">
                        <ThemeSwitcher />
                    </div>
                    <div className="h-px bg-border my-1" />
                    <button onClick={() => { void signOut(); close(); }} className="w-full text-left flex items-center gap-2 p-2 rounded text-sm hover:bg-accent"><LogOut size={16} /> {user?.kind === 'guest' ? 'Leave the trial' : 'Sign out'}</button>
                </div>
            )}
        </Popover>
    );
};

const NavItem: FC<{ icon: ReactNode; label: string; isActive?: boolean; disabled?: boolean; onClick: () => void; isPage?: boolean; }> = ({ icon, label, isActive = false, disabled, onClick, isPage = false }) => {
    const { isCollapsed } = useSidebar();

    const content = (
         <button
            onClick={onClick}
            disabled={disabled}
            aria-label={isCollapsed ? label : undefined}
            aria-current={isActive ? 'page' : undefined}
            className={cn(
                "w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors relative",
                isActive 
                    ? "text-foreground bg-accent" 
                    : "text-muted-foreground hover:bg-accent/50 hover:text-foreground",
                isCollapsed ? "justify-center" : "justify-start",
                isPage ? "py-1.5" : "py-2",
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
        return <Tooltip content={label} placement="right" align="center">{content}</Tooltip>;
    }

    return content;
};

/** A group of one needs no heading that says the same word again. */
const Group: FC<{ title?: string; children: ReactNode }> = ({ title, children }) => {
    const { isCollapsed } = useSidebar();
    return (
        <div className="p-2 space-y-1">
            {title && !isCollapsed && <h2 className="text-xs font-semibold text-muted-foreground px-3 pt-2 pb-1">{title}</h2>}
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
    } = useDashboard();
    const { user } = useAuth();
    const { isCollapsed, setMobileOpen } = useSidebar();
    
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
                    <NavItem icon={<Home size={20} />} label="All pages" onClick={handleHomeNavigation} isActive={currentView === 'dashboard' && !activePage} />
                    {activeWorkspace?.pages.map(p => <PageMenuItem key={p.id} page={p} onNavigate={() => setMobileOpen(false)} />)}
                    <NavItem icon={<Plus size={20} />} label="New page" onClick={closing(addPage)} isPage />
                </Group>
                <Group>
                    <NavItem icon={<Database size={20} />} label="Data" onClick={() => handleNavigation('datasources')} isActive={DATA_VIEWS.includes(currentView)} />
                </Group>
                <Group title="Analyze">
                    <NavItem icon={<Lightbulb size={20} />} label="Find what changed" onClick={() => handleNavigation('insightHub')} isActive={currentView === 'insightHub'} />
                    <NavItem icon={<BrainCircuit size={20} />} label="Predict" onClick={() => handleNavigation('predictive')} disabled={dataSources.size === 0} isActive={currentView === 'predictive'} />
                    {user?.kind !== 'guest' && <NavItem icon={<MessageSquare size={20} />} label={isAiReady ? 'Ask AI' : 'Connect AI'} onClick={isAiReady ? closing(openChatModal) : () => handleNavigation('settings', { tab: 'ai' })} />}
                </Group>
                <Group title="Present">
                    <NavItem icon={<BookOpen size={20} />} label="Stories" onClick={() => handleNavigation('stories')} disabled={dataSources.size === 0} isActive={currentView === 'stories'} />
                </Group>
                {user?.role === 'ADMIN' && (
                    <Group>
                        <NavItem icon={<ShieldCheck size={20} />} label="Admin" onClick={() => handleNavigation('admin')} isActive={currentView === 'admin'} />
                    </Group>
                )}
            </SidebarContent>

            <SidebarFooter className="p-4">
                {user?.kind === 'guest' && !isCollapsed && (
                    <div className="text-sm">
                        <p className="text-muted-foreground">Your work is only in this browser.</p>
                        <button onClick={() => void signOut('signup')} className="mt-1 font-medium text-primary hover:underline">Create an account to keep it</button>
                    </div>
                )}
                <FirstSteps />
                <Button onClick={closing(openAddDataSourceModal)} aria-label="Add data" className="w-full">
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