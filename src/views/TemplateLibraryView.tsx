import React, { useState, useMemo } from 'react';
import _ from 'lodash';
import { Search as MagnifyingGlass, ListFilter as FunnelSimple, List as ListBullets, BarChart3 as ChartBar, Wallet, Users } from 'lucide-react';
import { useDashboard } from '../contexts/DashboardProvider';
import { Template } from '../utils/types';
import { ViewHeader } from '../components/common/ViewHeader';
import { inputClasses, cn } from '../components/ui/utils';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Sheet, SheetContent } from '../components/ui/Sheet';
import { DASHBOARD_TEMPLATES } from '../utils/constants';
import { motion } from 'framer-motion';
import { useMediaQuery } from '../hooks/useMediaQuery';

const categoryIcons: Record<string, React.ReactNode> = {
    'All': <ListBullets size={16} />,
    'Sales': <ChartBar size={16} />,
    'Marketing': <Wallet size={16} />,
    'Finance': <Wallet size={16} />,
    'Operations': <ListBullets size={16} />,
    'HR Analytics': <Users size={16} />,
    'General': <ListBullets size={16} />,
    'Custom': <ListBullets size={16} />,
};

/** The real layout of the page, drawn small. */
const LayoutPreview: React.FC<{ template: Template }> = ({ template }) => {
    const items = template.page.layouts?.lg || [];
    const rows = Math.max(1, ...items.map(item => item.y + item.h));
    return (
        <div className="relative w-full h-full" aria-hidden="true">
            {items.map(item => (
                <div key={item.i} className="absolute p-0.5" style={{ left: `${(item.x / 24) * 100}%`, width: `${(item.w / 24) * 100}%`, top: `${(item.y / rows) * 100}%`, height: `${(item.h / rows) * 100}%` }}>
                    <div className="w-full h-full rounded bg-primary/20" />
                </div>
            ))}
        </div>
    );
};

const TemplateCard: React.FC<{ template: Template; onSelect: () => void; onPreview: () => void; }> = ({ template, onSelect, onPreview }) => {
    const MotionDiv = motion.div as any;
    return (
        <MotionDiv
            layout
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            className="group bg-card rounded-xl border border-border shadow-sm transition-all duration-300 hover:border-primary hover:shadow-lg hover:-translate-y-1 flex flex-col overflow-hidden"
        >
            <div className="h-40 bg-secondary/30 flex items-center justify-center relative p-4 border-b border-border">
                <LayoutPreview template={template} />
            </div>
            <div className="p-4 flex-grow flex flex-col">
                <h3 className="font-bold text-lg text-foreground">{template.name}</h3>
                <p className="text-sm text-muted-foreground mt-1 flex-grow">{template.description}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                    {(template.tags || []).map(tag => <Badge key={tag} variant="secondary">{tag}</Badge>)}
                </div>
                <div className="mt-4 pt-4 border-t border-border space-y-2 text-sm">
                    <div className="flex items-center gap-2">
                        <ListBullets size={16} className="text-primary"/>
                        <span className="text-muted-foreground">Includes {(template.page.widgets || []).length} widgets</span>
                    </div>
                </div>
            </div>
            <div className="border-t border-border flex items-stretch">
                <Button variant="ghost" className="flex-1 rounded-none rounded-bl-xl h-auto py-3" onClick={onPreview}>
                    Preview
                </Button>
                <div className="w-px bg-border"></div>
                <Button className="flex-1 rounded-none rounded-br-xl h-auto py-3" onClick={onSelect}>
                    Use this
                </Button>
            </div>
        </MotionDiv>
    );
};

export const TemplateLibraryView: React.FC = () => {
    const { addNewPage, openFieldMappingModal, userTemplates, openTemplatePreviewModal, setView } = useDashboard();
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedCategory, setSelectedCategory] = useState('All');
    const isMobile = useMediaQuery('(max-width: 1023px)');
    const [isFilterOpen, setIsFilterOpen] = useState(false);
    
    const allTemplates = [...DASHBOARD_TEMPLATES, ...userTemplates];
    const categories = ['All', ..._.uniq(allTemplates.map(t => t.category))];

    const filteredAndSortedTemplates = useMemo(() => {
        const templates = allTemplates.filter(template => {
            const categoryMatch = selectedCategory === 'All' || template.category === selectedCategory;
            const searchMatch = template.name.toLowerCase().includes(searchTerm.toLowerCase()) || template.description.toLowerCase().includes(searchTerm.toLowerCase());
            return categoryMatch && searchMatch;
        });

        return _.sortBy(templates, 'name');
    }, [allTemplates, searchTerm, selectedCategory]);

    const handleSelect = (template: Template) => {
        if (template.requiredFields && template.requiredFields.length > 0) {
            openFieldMappingModal(template, () => setView('templates'));
        } else {
            addNewPage(template.page);
        }
    };
    
    const FilterPanel = () => (
        <div className="h-full flex flex-col">
            <h3 className="font-semibold text-foreground px-2 pt-4 pb-2 flex-shrink-0">Categories</h3>
            <div className="space-y-1 p-2 overflow-y-auto">
                {categories.map(cat => (
                    <button key={cat} onClick={() => {
                        setSelectedCategory(cat);
                        if(isMobile) setIsFilterOpen(false);
                    }} className={cn('w-full text-left flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors', selectedCategory === cat ? 'bg-primary/10 text-primary font-semibold' : 'text-muted-foreground hover:bg-accent hover:text-foreground')}>
                        {categoryIcons[cat] || <ListBullets size={16} />}
                        <span>{cat}</span>
                        <span className="ml-auto text-xs">{cat === 'All' ? allTemplates.length : allTemplates.filter(t => t.category === cat).length}</span>
                    </button>
                ))}
            </div>
        </div>
    );
    
    return (
        <div className="h-full flex flex-col bg-background">
            <ViewHeader icon={<ListBullets size={24} />} title="Dashboard Templates" showBackToDashboard={true}>
                 <div className="relative w-full max-w-xs">
                    <MagnifyingGlass size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"/>
                    <input type="text" placeholder="Search templates..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} className={cn(inputClasses, 'pl-9 h-10')} />
                </div>
                 {isMobile && <Button variant="outline" onClick={() => setIsFilterOpen(true)}><FunnelSimple /> Filter</Button>}
            </ViewHeader>
            <div className="flex-grow flex min-h-0">
                <aside className="w-64 flex-shrink-0 bg-background border-r border-border hidden lg:flex flex-col">
                    <FilterPanel />
                </aside>
                {isMobile && (
                    <Sheet open={isFilterOpen} onOpenChange={setIsFilterOpen}>
                        <SheetContent side="left" className="w-[300px] p-0 flex flex-col">
                           <FilterPanel />
                        </SheetContent>
                    </Sheet>
                )}

                <div className="flex-grow flex flex-col min-h-0">
                    <div className="flex-shrink-0 p-4 border-b border-border flex items-center justify-between">
                         <p className="text-sm text-muted-foreground">Showing {filteredAndSortedTemplates.length} templates</p>
                    </div>
                    <div className="flex-grow p-6 overflow-y-auto bg-secondary/30">
                        {filteredAndSortedTemplates.length > 0 ? (
                            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
                                {filteredAndSortedTemplates.map(template => (
                                    <TemplateCard 
                                        key={template.id} 
                                        template={template} 
                                        onSelect={() => handleSelect(template)} 
                                        onPreview={() => openTemplatePreviewModal(template)} 
                                    />
                                ))}
                            </div>
                        ) : (
                            <div className="flex flex-col items-center justify-center h-full text-center text-muted-foreground">
                                <MagnifyingGlass size={48} className="mb-4" />
                                <h3 className="font-semibold text-lg text-foreground">No Templates Found</h3>
                                <p>Your search for "{searchTerm}" did not match any templates.</p>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};
