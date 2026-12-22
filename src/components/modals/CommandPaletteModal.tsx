import { useState, useEffect, useMemo, useRef, FC, ReactNode } from 'react';
import _ from 'lodash';
import { 
    Search, Plus, SunMoon, File, BarChart, Table, Database, Share, Settings, BookOpen, Timer, SlidersHorizontal, Lightbulb, Command, Palette,
    Home, Pencil, Upload, BrainCircuit, MessageSquare, ShieldCheck
} from 'lucide-react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { useAuth } from '../../contexts/AuthProvider';
import { SearchableItem } from '../../utils/types';
import { Dialog, DialogOverlay, DialogContent } from '../ui/Dialog';
import { cn } from '../ui/utils';
import { motion, AnimatePresence } from 'framer-motion';
import { AnimatedStars } from '../../views/auth/AnimatedStars';
import { COLOR_PALETTES, THEME_DEFINITIONS } from '../../utils/constants';

interface ItemGroup {
    // FIX: Correctly type `title` to match `SearchableItem['category']` to resolve the type predicate error.
    title: SearchableItem['category'];
    items: SearchableItem[];
}

const Kbd: FC<{ children: ReactNode }> = ({ children }) => (
    <kbd className="pointer-events-none inline-flex h-5 select-none items-center gap-1 rounded border bg-muted px-1.5 font-mono text-[10px] font-medium text-muted-foreground opacity-100">
      {children}
    </kbd>
);

const CommandPalettePreview: FC<{ item: SearchableItem | null }> = ({ item }) => {
    if (!item) {
        return (
            <div className="flex flex-col items-center justify-center h-full text-center text-muted-foreground p-8">
                <Command size={48} />
                <p className="mt-4 text-sm">Details about the selected command will appear here.</p>
            </div>
        );
    }

    return (
        <div className="p-6 flex flex-col h-full">
            <div className="text-primary text-4xl mb-4">{item.icon}</div>
            <h3 className="text-xl font-bold font-display text-foreground">{item.title}</h3>
            {item.context && <p className="text-sm text-primary font-semibold mt-1">{item.context}</p>}
            <p className="text-muted-foreground mt-3 flex-grow">{item.description}</p>
            {item.shortcut && (
                 <div className="mt-4 flex items-center gap-2">
                    {item.shortcut.map(key => <Kbd key={key}>{key}</Kbd>)}
                </div>
            )}
        </div>
    );
};


export const CommandPaletteModal: FC<{ isOpen: boolean; onClose: () => void; }> = ({ isOpen, onClose }) => {
    const { 
        workspaces, 
        activePage, 
        setActivePageId, 
        setView, 
        openWidgetEditorModal, 
        openWidgetEditorForNewWidget,
        setScrollToWidgetId, 
        toggleThemeMode,
        openPerformanceAnalyzer,
        openAddControlModal,
        dataSources,
        setThemeConfig,
        setDashboardDefaults,
        setChartLibrary,
        addPage,
        openAddDataSourceModal,
        openParameterModal,
        openChatModal,
        isAiReady,
    } = useDashboard();
    const { user } = useAuth();
    
    const [query, setQuery] = useState('');
    const [activeIndex, setActiveIndex] = useState(0);
    const [isReady, setIsReady] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);
    const activeItemRef = useRef<HTMLButtonElement>(null);
    const MotionDiv = motion.div;

    useEffect(() => {
        if (isOpen) {
            setTimeout(() => inputRef.current?.focus(), 100);
            const timer = setTimeout(() => setIsReady(true), 50);
            return () => clearTimeout(timer);
        } else {
            setQuery('');
            setIsReady(false);
        }
    }, [isOpen]);

    const allItems = useMemo((): SearchableItem[] => {
        if (!isReady) return [];
        const actionItems: SearchableItem[] = [
            { id: 'action-add-data', category: 'Actions', title: 'Add data', description: 'Upload a file or connect a web address.', icon: <Upload />, action: openAddDataSourceModal },
            { id: 'action-add-widget', category: 'Actions', title: 'New widget', description: 'Pick fields and a chart type.', icon: <Plus />, action: () => openWidgetEditorForNewWidget() },
            { id: 'action-add-control', category: 'Actions', title: 'Add a control', description: 'Add a filter or a parameter to the current page.', icon: <SlidersHorizontal />, action: openAddControlModal },
            { id: 'action-parameters', category: 'Actions', title: 'Parameters', description: 'Values you can change and use in formulas.', icon: <SlidersHorizontal />, action: openParameterModal },
            { id: 'action-open-performance', category: 'Actions', title: 'Performance', description: 'See how long each widget on the current page takes to calculate.', icon: <Timer />, action: openPerformanceAnalyzer },
        ];

        const quickSettingItems: SearchableItem[] = [
            // Light or dark stays as it is; the toggle below changes that
            ...THEME_DEFINITIONS.map((theme): SearchableItem => ({
                id: `theme-${theme.id}`,
                category: 'Quick Settings',
                title: `Theme: ${theme.name}`,
                description: `Use the ${theme.name} theme.`,
                icon: <Palette />,
                action: () => setThemeConfig(c => ({ ...c, name: theme.id })),
            })),
            ...Object.keys(COLOR_PALETTES).map((paletteName): SearchableItem => ({
                id: `palette-${paletteName}`,
                category: 'Quick Settings',
                title: `Colors: Set palette to ${paletteName}`,
                description: `Change the default color palette for charts to ${paletteName}.`,
                icon: <Palette />,
                action: () => setDashboardDefaults(d => ({ ...d, colorPalette: paletteName })),
            })),
            ...(['echarts', 'apexcharts', 'recharts'] as const).map((engine): SearchableItem => ({
                id: `engine-${engine}`,
                category: 'Quick Settings',
                title: `Engine: Set charting to ${_.capitalize(engine)}`,
                description: `Change the underlying chart rendering library to ${_.capitalize(engine)}.`,
                icon: <BarChart />,
                action: () => setChartLibrary(engine),
            })),
            { id: 'action-toggle-theme-mode', category: 'Quick Settings', title: 'Switch between light and dark', description: 'Changes the whole app.', icon: <SunMoon />, action: toggleThemeMode },
        ];
        
        const navigationItems: SearchableItem[] = [
            { id: 'view-pages', category: 'Navigation', title: 'All pages', description: 'See every page you have made.', icon: <Home />, action: () => { setActivePageId(null); setView('dashboard'); } },
            { id: 'view-new-page', category: 'Navigation', title: 'New page', description: 'Start empty or from a template.', icon: <Plus />, action: addPage },
            { id: 'view-sources', category: 'Navigation', title: 'Sources', context: 'Data', description: 'The files and addresses your data comes from.', icon: <Database />, action: () => setView('datasources') },
            // The sidebar and the tabs switch these off too while there is no data
            ...(dataSources.size > 0 ? [
                { id: 'view-studio', category: 'Navigation', title: 'Clean', context: 'Data', description: 'Rename, fix and add columns.', icon: <Pencil />, action: () => setView('studio') },
                { id: 'view-modeler', category: 'Navigation', title: 'Join', context: 'Data', description: 'Join sources that share a field.', icon: <Share />, action: () => setView('modeler') },
                { id: 'view-explorer', category: 'Navigation', title: 'Browse', context: 'Data', description: 'Search, sort and filter every row.', icon: <Table />, action: () => setView('explorer') },
            ] satisfies SearchableItem[] : []),
            { id: 'view-insights', category: 'Navigation', title: 'Find what changed', description: 'See what stands out in your data.', icon: <Lightbulb />, action: () => setView('insightHub') },
            ...(dataSources.size > 0 ? [
                { id: 'view-predict', category: 'Navigation', title: 'Predict', description: 'Estimate a number or an outcome from other fields.', icon: <BrainCircuit />, action: () => setView('predictive') },
            ] satisfies SearchableItem[] : []),
            isAiReady
                ? { id: 'view-ai', category: 'Navigation', title: 'Ask AI', description: 'Ask questions about your data.', icon: <MessageSquare />, action: openChatModal }
                : { id: 'view-ai', category: 'Navigation', title: 'Connect AI', description: 'Add your own key.', icon: <MessageSquare />, action: () => setView('settings', { tab: 'ai' }) },
            ...(dataSources.size > 0 ? [
                { id: 'view-stories', category: 'Navigation', title: 'Stories', description: 'Put your charts on slides and present them.', icon: <BookOpen />, action: () => setView('stories') },
            ] satisfies SearchableItem[] : []),
            ...(user?.role === 'ADMIN' ? [
                { id: 'view-admin', category: 'Navigation', title: 'Admin', description: 'Users, keys and the log.', icon: <ShieldCheck />, action: () => setView('admin') },
            ] satisfies SearchableItem[] : []),
            { id: 'view-settings', category: 'Navigation', title: 'Settings', description: 'Your profile, theme and defaults.', icon: <Settings />, action: () => setView('settings') },
        ];
        
        const pageItems: SearchableItem[] = [];
        workspaces.forEach(ws => {
            if(!ws || !ws.pages) return;
            ws.pages.forEach(page => {
                pageItems.push({ id: `page-${page.id}`, category: 'Pages', title: page.name, context: `Workspace: ${ws.name}`, description: 'Open this page.', icon: <File />, action: () => { setActivePageId(page.id); setView('dashboard'); } });
            });
        });

        const widgetItems: SearchableItem[] = [];
        if(activePage) {
            activePage.widgets.forEach(widget => {
                widgetItems.push({ id: `widget-${widget.id}`, category: 'Widgets', title: `Jump to: ${widget.title}`, context: `Page: ${activePage.name}`, description: 'Scroll to this widget on the current page.', icon: <BarChart />, action: () => setScrollToWidgetId(widget.id) });
            });
        }
        
        return _.uniqBy([...actionItems, ...quickSettingItems, ...navigationItems, ...pageItems, ...widgetItems], 'id');
    }, [workspaces, activePage, dataSources, openWidgetEditorModal, openWidgetEditorForNewWidget, setView, setActivePageId, setScrollToWidgetId, toggleThemeMode, openPerformanceAnalyzer, openAddControlModal, setThemeConfig, setDashboardDefaults, setChartLibrary, isReady, addPage, openAddDataSourceModal, openParameterModal, openChatModal, isAiReady, user]);
    
    const filteredGroups = useMemo((): ItemGroup[] => {
        const itemsToFilter = query ? allItems.filter(item =>
            item.title.toLowerCase().includes(query.toLowerCase()) ||
            item.description?.toLowerCase().includes(query.toLowerCase()) ||
            item.context?.toLowerCase().includes(query.toLowerCase())
        ) : allItems;

        
        const groupOrder = ['Actions', 'Quick Settings', 'Pages', 'Widgets', 'Navigation'] as const;
        
        const grouped = _.groupBy(itemsToFilter, 'category') as { [key in SearchableItem['category']]?: SearchableItem[] };
        
        return groupOrder
            .map(title => ({
                title,
                items: grouped[title],
            }))
            .filter((group): group is ItemGroup => group.items !== undefined && group.items.length > 0);
    }, [query, allItems, isReady]);

    const flatFilteredItems = useMemo(() => filteredGroups.flatMap(g => g.items), [filteredGroups]);
    
    useEffect(() => {
        setActiveIndex(0);
    }, [query]);

    useEffect(() => {
        activeItemRef.current?.scrollIntoView({ block: 'nearest' });
    }, [activeIndex]);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (!isOpen) return;
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIndex(i => (i + 1) % (flatFilteredItems.length || 1));
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIndex(i => (i - 1 + (flatFilteredItems.length || 0)) % (flatFilteredItems.length || 1));
            } else if (e.key === 'Enter') {
                e.preventDefault();
                const item = flatFilteredItems[activeIndex];
                if (item) {
                    item.action();
                    onClose();
                }
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, flatFilteredItems, activeIndex, onClose]);

    if (!isOpen) return null;
    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogOverlay />
            <DialogContent
                containerClassName="w-[95%] max-w-4xl max-h-[70vh] h-full top-[15vh] translate-y-0"
                className="p-0 overflow-hidden shadow-2xl"
            >
                <div className="command-palette-container w-full h-full flex relative">
                    <AnimatedStars />
                    <div className="w-full h-full flex z-10">
                        <div className="w-full md:w-1/2 flex flex-col border-r border-border/20">
                            <div className="flex items-center gap-3 p-4 border-b border-border/20 flex-shrink-0">
                                <Search size={20} className="text-muted-foreground"/>
                                <input ref={inputRef} type="text" value={query} onChange={e => setQuery(e.target.value)} placeholder="Type a command or search..." className="w-full bg-transparent focus:outline-none text-base placeholder:text-muted-foreground"/>
                                <Kbd>esc</Kbd>
                            </div>
                            <div className="flex-grow overflow-y-auto">
                                <AnimatePresence mode="wait">
                                    <MotionDiv
                                        key={query ? 'results' : 'suggestions'}
                                        initial={{ opacity: 0 }}
                                        animate={{ opacity: 1 }}
                                        exit={{ opacity: 0 }}
                                        transition={{ duration: 0.15 }}
                                    >
                                        {!isReady ? (
                                            <div className="p-8 space-y-4">
                                                <div className="h-4 bg-secondary/50 rounded w-3/4 animate-pulse"></div>
                                                <div className="h-4 bg-secondary/50 rounded w-1/2 animate-pulse"></div>
                                                <div className="h-4 bg-secondary/50 rounded w-2/3 animate-pulse"></div>
                                            </div>
                                        ) : filteredGroups.length === 0 ? (
                                            <p className="text-center text-muted-foreground p-8">No results found.</p>
                                        ) : (
                                            filteredGroups.map(group => (
                                                <div key={group.title} className="p-2">
                                                    <h3 className="text-xs font-semibold text-muted-foreground uppercase px-3 py-1">{group.title}</h3>
                                                    {group.items.map(item => {
                                                        const isSelected = flatFilteredItems[activeIndex]?.id === item.id;
                                                        return (
                                                            <button
                                                                ref={isSelected ? activeItemRef : null}
                                                                key={item.id}
                                                                onClick={() => { item.action(); onClose(); }}
                                                                className={cn('w-full flex justify-between items-center text-left p-3 rounded-lg transition-colors duration-100 relative', isSelected && 'bg-primary/10 command-palette-item--active')}
                                                            >
                                                                <div className="flex items-center gap-3 truncate">
                                                                    <div className={cn("flex-shrink-0", isSelected ? 'text-primary' : 'text-muted-foreground')}>{item.icon}</div>
                                                                    <div className="truncate">
                                                                        <p className={cn("truncate", isSelected ? "text-primary font-semibold" : "text-foreground")}>{item.title}</p>
                                                                        {item.context && <p className="text-xs text-muted-foreground truncate">{item.context}</p>}
                                                                    </div>
                                                                </div>
                                                                {isSelected && <div className="flex items-center gap-2 flex-shrink-0"><Kbd>↵</Kbd></div>}
                                                            </button>
                                                        )
                                                    })}
                                                </div>
                                            ))
                                        )}
                                    </MotionDiv>
                                </AnimatePresence>
                            </div>
                        </div>
                         <div className="hidden md:block w-1/2 command-palette-preview">
                            <CommandPalettePreview item={flatFilteredItems[activeIndex] || null} />
                        </div>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
};