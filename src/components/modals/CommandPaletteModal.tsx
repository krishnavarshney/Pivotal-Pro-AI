import { useState, useEffect, useMemo, FC } from 'react';
import { Command as CommandPrimitive } from 'cmdk';
import { CommandInput } from '../ui/Command';
import * as _ from 'lodash-es';
import { 
    Search, Plus, SunMoon, File, BarChart, Table, Database, Share, Settings, BookOpen, Timer, SlidersHorizontal, Lightbulb, Palette,
    Home, Pencil, Upload, BrainCircuit, MessageSquare, ShieldCheck, CircleHelp, X
} from 'lucide-react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { useAuth } from '../../contexts/AuthProvider';
import { SearchableItem } from '../../utils/types';
import { Dialog, DialogOverlay, DialogContent } from '../ui/Dialog';
import { EmptyState } from '../arc/EmptyState';
import { Kbd } from '../ui/Kbd';
import { Button } from '../ui/Button';
import { COLOR_PALETTES, paletteLabel, THEME_DEFINITIONS } from '../../utils/constants';

interface ItemGroup {
    // FIX: Correctly type `title` to match `SearchableItem['category']` to resolve the type predicate error.
    title: SearchableItem['category'];
    items: SearchableItem[];
}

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
        addPage,
        openAddDataSourceModal,
        openParameterModal,
        openChatModal,
        isAiReady,
        toggleHelpMode,
    } = useDashboard();
    const { user } = useAuth();
    
    const [query, setQuery] = useState('');

    useEffect(() => { if (!isOpen) setQuery(''); }, [isOpen]);

    const allItems = useMemo((): SearchableItem[] => {
        if (!isOpen) return [];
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
                title: `Colors: Set palette to ${paletteLabel(paletteName)}`,
                description: `Change the default color palette for charts to ${paletteLabel(paletteName)}.`,
                icon: <Palette />,
                action: () => setDashboardDefaults(d => ({ ...d, colorPalette: paletteName })),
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
            { id: 'view-help', category: 'Navigation', title: 'Help', description: 'See what each part of this screen does.', icon: <CircleHelp />, action: toggleHelpMode },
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
    }, [workspaces, activePage, dataSources, openWidgetEditorModal, openWidgetEditorForNewWidget, setView, setActivePageId, setScrollToWidgetId, toggleThemeMode, openPerformanceAnalyzer, openAddControlModal, setThemeConfig, setDashboardDefaults, addPage, openAddDataSourceModal, openParameterModal, openChatModal, isAiReady, user]);
    
    const filteredGroups = useMemo((): ItemGroup[] => {
        const itemsToFilter = query ? allItems.filter(item =>
            item.title.toLowerCase().includes(query.toLowerCase()) ||
            item.description?.toLowerCase().includes(query.toLowerCase()) ||
            item.context?.toLowerCase().includes(query.toLowerCase())
        ) : allItems.filter(item => item.category !== 'Quick Settings'); // Themes and palettes only when asked for

        
        const groupOrder = ['Actions', 'Pages', 'Navigation', 'Widgets', 'Quick Settings'] as const;
        
        const grouped = _.groupBy(itemsToFilter, 'category') as { [key in SearchableItem['category']]?: SearchableItem[] };
        
        return groupOrder
            .map(title => ({
                title,
                items: grouped[title],
            }))
            .filter((group): group is ItemGroup => group.items !== undefined && group.items.length > 0);
    }, [query, allItems]);

    if (!isOpen) return null;
    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogOverlay />
            <DialogContent label="Search" hideCloseButton containerClassName="w-[95%] max-w-2xl top-[15vh] [translate:-50%]" className="h-[70vh] overflow-hidden shadow-2xl">
                <CommandPrimitive shouldFilter={false} loop label="Search" className="flex min-h-0 flex-1 flex-col">
                    <div className="flex flex-shrink-0 items-center gap-3 border-b border-border/50 p-4">
                        <Search size={20} aria-hidden className="text-muted-foreground" />
                        <CommandInput autoFocus value={query} onValueChange={setQuery} placeholder="Type a command or search..." className="w-full bg-transparent text-base placeholder:text-muted-foreground focus:outline-none" />
                        <span className="max-md:hidden"><Kbd>esc</Kbd></span>
                        <Button variant="ghost" size="icon" aria-label="Close" onClick={onClose} className="-my-2 -mr-2 md:hidden"><X size={18} /></Button>
                    </div>
                    <CommandPrimitive.List label="Results" className="min-h-0 flex-1 overflow-y-auto">
                        <CommandPrimitive.Empty><EmptyState title={`Nothing found for "${query}"`}>Try the name of a page, a widget or an action.</EmptyState></CommandPrimitive.Empty>
                        {filteredGroups.map(group => (
                            <CommandPrimitive.Group key={group.title} heading={group.title} className="p-2 [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:text-muted-foreground">
                                {group.items.map(item => (
                                    <CommandPrimitive.Item key={item.id} value={item.id} onSelect={() => { item.action(); onClose(); }} className="group flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 data-[selected=true]:bg-primary/10">
                                        <span className="flex-shrink-0 text-muted-foreground group-data-[selected=true]:text-primary">{item.icon}</span>
                                        <span className="min-w-0 flex-1">
                                            <span className="block truncate group-data-[selected=true]:font-medium group-data-[selected=true]:text-primary">{item.title}</span>
                                            <span className="block truncate text-xs text-muted-foreground">{item.context || item.description}</span>
                                        </span>
                                        <span className="hidden flex-shrink-0 group-data-[selected=true]:block"><Kbd>↵</Kbd></span>
                                    </CommandPrimitive.Item>
                                ))}
                            </CommandPrimitive.Group>
                        ))}
                    </CommandPrimitive.List>
                </CommandPrimitive>
            </DialogContent>
        </Dialog>
    );
};
