import { v4 as newId } from 'uuid';
import { useState, useEffect, useMemo, useRef, FC, ReactElement } from 'react';
import _ from 'lodash';
import { useDashboard } from '../contexts/DashboardProvider';
import { useAuth } from '../contexts/AuthProvider';
import { Story, StoryPage, StoryPageType, WidgetState } from '../utils/types';
import { Button } from '../components/ui/Button';
import { textareaClasses, inputClasses, segmentClasses, cn } from '../components/ui/utils';
import { FormattedInsight } from '../components/ui/FormattedInsight';
// FIX: Replaced missing lucide-react icons with their correct counterparts.
import { Download, Plus, Presentation, Pencil, Trash, X, ArrowLeft, ArrowRight, BookOpen, Sparkle, Image as ImageIcon, Layout as LayoutIcon, Text, FileText, Expand, Shrink, PencilLine, Share2 } from 'lucide-react';
import { SelectWidgetForStoryModal } from '../components/modals/SelectWidgetForStoryModal';
import { DataProcessor } from '../components/common/DataProcessor';
// FIX: Corrected framer-motion import for Variants and aliased motion components.
import { motion, AnimatePresence, Reorder, type Variants } from 'framer-motion';
import { ViewHeader } from '../components/common/ViewHeader';
import { Popover } from '../components/ui/Popover';
import { Responsive, WidthProvider } from 'react-grid-layout';
import { useEscape } from '../hooks/useLayer';
import { createEmptyStory, hasUnsavedChanges } from '../utils/story';

const ResponsiveGridLayout = WidthProvider(Responsive);
const MotionDiv = motion.div as any;
const MotionReorder = Reorder as any;


// --- Sub-components for Editor & Presenter ---

const SlideThumbnail: FC<{ page: StoryPage, isSelected: boolean, onSelect: () => void }> = ({ page, isSelected, onSelect }) => {
    const { workspaces } = useDashboard();
    const allWidgets = useMemo(() => workspaces.flatMap(ws => ws.pages || []).flatMap(p => p.widgets || []), [workspaces]);
    const widget = useMemo(() => page.widgetId ? allWidgets.find(w => w.id === page.widgetId) : null, [page, allWidgets]);

    const getIcon = () => {
        switch (page.type) {
            case 'title': return <Text size={24} />;
            case 'text': return <Text size={24} />;
            case 'insight': return widget ? <ImageIcon size={24} /> : <ImageIcon size={24} className="opacity-50"/>;
            case 'layout': return <LayoutIcon size={24} />;
            default: return <div className="w-6 h-6 bg-muted rounded"/>;
        }
    };
    
    return (
        <button
            onClick={onSelect}
            className={cn(
                "w-full h-full p-2 border-2 rounded-lg flex flex-col items-center justify-center text-center transition-colors",
                isSelected ? 'border-primary bg-primary/10' : 'border-border bg-card hover:bg-accent'
            )}
        >
            <div className="text-primary">{getIcon()}</div>
            <p className="text-xs text-foreground font-semibold mt-2 truncate w-full">{page.title}</p>
        </button>
    );
};

/** Layout slides from earlier still show, but there is no way to fill a new one. */
type NewSlideType = Exclude<StoryPageType, 'layout'>;

const NewSlideMenu: FC<{ onSelect: (type: NewSlideType) => void }> = ({ onSelect }) => {
    const slideTypes: { type: NewSlideType; title: string; icon: ReactElement; description: string }[] = [
        { type: 'title', title: 'Title slide', icon: <Text />, description: "A bold opening for your story." },
        { type: 'text', title: 'Text slide', icon: <Text />, description: "Add context or summaries." },
        { type: 'insight', title: 'Insight slide', icon: <ImageIcon />, description: "Combine one widget with a narrative." },
    ];
    
    return (
        <div className="space-y-2">
            {slideTypes.map(st => (
                <button key={st.type} onClick={() => onSelect(st.type)} className="w-full text-left p-2 rounded-md hover:bg-accent flex items-center gap-3">
                    <div className="text-primary">{st.icon}</div>
                    <div>
                        <p className="font-semibold text-sm">{st.title}</p>
                        <p className="text-xs text-muted-foreground">{st.description}</p>
                    </div>
                </button>
            ))}
        </div>
    );
};


// --- Main Components: Presenter, Editor, List ---

const StoryPresenter: FC<{ story: Story; onClose: () => void }> = ({ story, onClose }) => {
    const [currentPageIndex, setCurrentPageIndex] = useState(0);
    const [direction, setDirection] = useState(0);
    const { workspaces } = useDashboard();
    const presenterRef = useRef<HTMLDivElement>(null);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [showNotes, setShowNotes] = useState(false);

    const allWidgets = useMemo(() => workspaces.flatMap(ws => ws.pages || []).flatMap(p => p.widgets || []), [workspaces]);
    const currentPage = story.pages[currentPageIndex];

    const paginate = (newDirection: number) => {
        if (newDirection > 0 && currentPageIndex < story.pages.length - 1) {
            setDirection(1);
            setCurrentPageIndex(currentPageIndex + 1);
        } else if (newDirection < 0 && currentPageIndex > 0) {
            setDirection(-1);
            setCurrentPageIndex(currentPageIndex - 1);
        }
    };
    
    const toggleFullscreen = () => {
        if (!presenterRef.current) return;
        if (!document.fullscreenElement) {
            presenterRef.current.requestFullscreen().catch(() => undefined);
        } else {
            document.exitFullscreen();
        }
    };

    // As a layer, so that page shortcuts stay quiet during a presentation
    useEscape(true, onClose);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'ArrowRight') paginate(1);
            else if (e.key === 'ArrowLeft') paginate(-1);
            else if (e.key.toLowerCase() === 'f') toggleFullscreen();
            else if (e.key.toLowerCase() === 'n') setShowNotes(s => !s);
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [currentPageIndex, story.pages.length]);
    
    useEffect(() => {
        const handleFullscreenChange = () => setIsFullscreen(!!document.fullscreenElement);
        document.addEventListener('fullscreenchange', handleFullscreenChange);
        return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
    }, []);

    const variants = {
        enter: (direction: number) => ({ x: direction > 0 ? '50%' : '-50%', scale: 0.9, opacity: 0 }),
        center: { zIndex: 1, x: 0, scale: 1, opacity: 1 },
        exit: (direction: number) => ({ zIndex: 0, x: direction < 0 ? '50%' : '-50%', scale: 0.9, opacity: 0 }),
    };

    const slideContentVariants = {
        hidden: { opacity: 0, y: 20 },
        visible: { opacity: 1, y: 0, transition: { duration: 0.5, delay: 0.3 } },
    };

    const renderSlide = (page: StoryPage) => {
        const content = (() => {
            switch (page.type) {
                case 'title':
                    return (
                        <div className="w-full h-full flex flex-col items-center justify-center text-center p-12 bg-transparent">
                            <h1 className="text-6xl md:text-8xl font-black font-display text-primary leading-tight">{page.title}</h1>
                            {page.subtitle && <h2 className="text-3xl md:text-4xl font-display text-foreground mt-6 leading-snug">{page.subtitle}</h2>}
                            {page.annotation && <div className="mt-12 max-w-3xl"><FormattedInsight text={page.annotation}/></div>}
                        </div>
                    );
                case 'text':
                    return (
                        <div className="w-full h-full flex flex-col justify-center p-12 bg-card rounded-xl overflow-y-auto">
                            <h2 className="text-4xl font-bold font-display text-primary mb-6">{page.title}</h2>
                            <FormattedInsight text={page.annotation || ''} />
                        </div>
                    );
                case 'insight':
                    const widget = allWidgets.find(w => w.id === page.widgetId);
                    return (
                        <div className={cn("w-full h-full grid grid-cols-1 lg:grid-cols-2 gap-6", page.insightLayout === 'right' && 'lg:grid-cols-[2fr,1fr]')}>
                            <div className={cn("bg-card rounded-xl border overflow-hidden", page.insightLayout === 'right' ? 'lg:order-1' : 'lg:order-2')}>
                                {widget ? <DataProcessor widget={widget} /> : <div className="flex items-center justify-center h-full text-muted-foreground">Widget not found.</div>}
                            </div>
                            <aside className={cn("lg:col-span-1 bg-card rounded-xl border p-6 overflow-y-auto", page.insightLayout === 'right' ? 'lg:order-2' : 'lg:order-1')}>
                                <h3 className="text-2xl font-bold font-display text-foreground mb-4">{page.title || widget?.title}</h3>
                                <FormattedInsight text={page.annotation || ''} />
                            </aside>
                        </div>
                    );
                case 'layout':
                    const layoutWidgets = (page.widgetIds || []).map(id => allWidgets.find(w => w.id === id)).filter((w): w is WidgetState => !!w);
                    return (
                        <div className="w-full h-full bg-card rounded-xl border overflow-hidden p-4">
                            <h2 className="text-2xl font-bold font-display text-foreground mb-4 px-2">{page.title}</h2>
                             <ResponsiveGridLayout
                                layouts={page.layoutConfig}
                                breakpoints={{ lg: 1200 }}
                                cols={{ lg: 24 }}
                                rowHeight={30}
                                isDraggable={false} isResizable={false}
                                className="layout h-full"
                            >
                                {layoutWidgets.map(w => (
                                    <div key={w.id} className="h-full w-full">
                                        <DataProcessor widget={w} />
                                    </div>
                                ))}
                            </ResponsiveGridLayout>
                        </div>
                    );
                default:
                    return <div className="flex items-center justify-center h-full text-muted-foreground">Unsupported slide type.</div>;
            }
        })();
        return (
            <MotionDiv variants={slideContentVariants} initial="hidden" animate="visible" className="w-full h-full">
                {content}
            </MotionDiv>
        );
    };

    return (
        <div ref={presenterRef} className="fixed inset-0 bg-background z-50 flex flex-col presenter-background">
            <header className="p-4 flex-shrink-0 flex justify-between items-center border-b border-border/50 relative">
                <h2 className="min-w-0 truncate text-xl font-bold text-foreground font-display">{story.title}</h2>
                <div className="flex items-center gap-2">
                    <span className="text-sm text-muted-foreground whitespace-nowrap">{currentPageIndex + 1} / {story.pages.length}</span>
                    <Button variant="ghost" size="icon" aria-label="Previous slide" className="h-9 w-9" onClick={() => paginate(-1)} disabled={currentPageIndex === 0}><ArrowLeft size={16}/></Button>
                    <Button variant="ghost" size="icon" aria-label="Next slide" className="h-9 w-9" onClick={() => paginate(1)} disabled={currentPageIndex === story.pages.length - 1}><ArrowRight size={16}/></Button>
                    <Button variant="ghost" size="icon" aria-label="Notes" className="h-9 w-9" onClick={() => setShowNotes(s => !s)}><FileText size={16}/></Button>
                    <Button variant="ghost" size="icon" aria-label="Full screen" className="h-9 w-9" onClick={toggleFullscreen}>{isFullscreen ? <Shrink size={16} /> : <Expand size={16} />}</Button>
                    <Button variant="ghost" size="icon" aria-label="Close presentation" className="h-9 w-9" onClick={onClose}><X size={16}/></Button>
                </div>
                <div className="absolute bottom-0 left-0 right-0 h-1 bg-border/20">
                    <motion.div
                        className="h-1 bg-primary"
                        animate={{ width: `${((currentPageIndex + 1) / story.pages.length) * 100}%` }}
                        transition={{ duration: 0.5, ease: 'easeInOut' }}
                    />
                </div>
            </header>
            <div className="flex-grow flex min-h-0 relative p-6">
                <AnimatePresence initial={false} custom={direction}>
                    <MotionDiv
                        key={currentPageIndex}
                        custom={direction}
                        variants={variants}
                        initial="enter"
                        animate="center"
                        exit="exit"
                        transition={{ type: "spring", stiffness: 200, damping: 25 }}
                        className="absolute inset-6"
                    >
                         {currentPage && renderSlide(currentPage)}
                    </MotionDiv>
                </AnimatePresence>
            </div>
            <AnimatePresence>
                {showNotes && currentPage?.presenterNotes && (
                    <motion.aside
                        initial={{ y: "100%" }}
                        animate={{ y: "0%" }}
                        exit={{ y: "100%" }}
                        transition={{ duration: 0.3, ease: 'easeInOut' }}
                        className="absolute bottom-0 left-0 right-0 h-1/3 bg-card border-t border-border/50 shadow-2xl flex flex-col"
                    >
                        <header className="p-3 border-b border-border/50 flex items-center justify-between">
                            <h4 className="font-semibold text-sm flex items-center gap-2"><FileText /> Presenter notes</h4>
                            <Button variant="ghost" size="icon" aria-label="Close notes" className="h-7 w-7" onClick={() => setShowNotes(false)}><X size={14} /></Button>
                        </header>
                        <div className="p-4 overflow-y-auto">
                            <FormattedInsight text={currentPage.presenterNotes} />
                        </div>
                    </motion.aside>
                )}
            </AnimatePresence>
        </div>
    );
};

export const StoryEditor: FC<{ onBack: () => void }> = ({ onBack }) => {
    const { editingStory, setEditingStory, saveStory, stories, workspaces, getWidgetAnalysisText, isAiReady, openConfirmationModal } = useDashboard();
    const [isWidgetSelectorOpen, setWidgetSelectorOpen] = useState(false);
    const [widgetSelectorCallback, setWidgetSelectorCallback] = useState<(id: string) => void>(() => {});
    const [selectedPageId, setSelectedPageId] = useState<string | null>(null);
    const [isNewSlideMenuOpen, setIsNewSlideMenuOpen] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const allWidgets = useMemo(() => workspaces.flatMap(ws => ws.pages || []).flatMap(p => p.widgets || []), [workspaces]);

    useEffect(() => {
        if (editingStory) {
            if (editingStory.focusPageId) {
                setSelectedPageId(editingStory.focusPageId);
                setEditingStory(current => current ? { ...current, focusPageId: undefined } : null);
            } else if (!selectedPageId && editingStory.story.pages.length > 0) {
                setSelectedPageId(editingStory.story.pages[0].id);
            }
        }
    }, [editingStory, selectedPageId, setEditingStory]);
    
    if (!editingStory) return null;
    const { story } = editingStory;

    const selectedPage = story.pages.find(p => p.id === selectedPageId);

    const updateStory = (updater: (story: Story) => Story) => {
        setEditingStory(current => current ? { ...current, story: updater(current.story) } : null);
    };

    const addStoryPage = (pageType: NewSlideType) => {
        const newPageId = newId();
        let newPage: StoryPage;
        const pageNumber = story.pages.length + 1;

        switch (pageType) {
            case 'title': newPage = { id: newPageId, type: 'title', title: `Title slide ${pageNumber}`, subtitle: 'Your subtitle here' }; break;
            case 'text': newPage = { id: newPageId, type: 'text', title: `Text slide ${pageNumber}`, annotation: '' }; break;
            case 'insight': {
                const addInsightPage = (widgetId: string) => {
                    const widget = allWidgets.find(w => w.id === widgetId);
                    const insightPage: StoryPage = { id: newPageId, type: 'insight', title: widget?.title || `Insight ${pageNumber}`, widgetId, annotation: '', insightLayout: 'left' };
                    updateStory(s => ({ ...s, pages: [...s.pages, insightPage] }));
                    setSelectedPageId(newPageId);
                };
                setWidgetSelectorCallback(() => addInsightPage);
                setWidgetSelectorOpen(true);
                return;
            }
        }
        updateStory(s => ({ ...s, pages: [...s.pages, newPage] }));
        setSelectedPageId(newPageId);
    };

    const handleGenerateAnnotation = async () => {
        if (!selectedPage || selectedPage.type !== 'insight') return;
        const widget = allWidgets.find(w => w.id === selectedPage.widgetId);
        if(!widget) return;
        const annotation = await getWidgetAnalysisText(widget as WidgetState);
        if (annotation) updateStory(s => ({ ...s, pages: s.pages.map(p => p.id === selectedPageId ? {...p, annotation} : p) }));
    };

    // Closes the editor once the server has the story
    const handleSave = async () => {
        setIsSaving(true);
        await saveStory(story);
        setIsSaving(false);
    };

    const handleBack = () => {
        if (!hasUnsavedChanges(story, stories)) return onBack();
        openConfirmationModal({
            title: 'Discard your changes?',
            message: 'This story has changes that are not saved.',
            confirmLabel: 'Discard',
            cancelLabel: 'Keep editing',
            onConfirm: onBack,
        });
    };

    const renderCanvas = () => {
        if (!selectedPage) return <div className="flex flex-col items-center justify-center gap-3 h-full text-center text-muted-foreground"><BookOpen size={48} /> {story.pages.length === 0 ? 'Add a slide to begin.' : 'Select a slide to edit it.'}</div>;
        switch (selectedPage.type) {
            case 'title':
            case 'text':
                return <div className="w-full h-full flex items-center justify-center p-8 bg-card rounded-lg border"><FormattedInsight text={`# ${selectedPage.title || ''}\n## ${selectedPage.subtitle || ''}\n${selectedPage.annotation || ''}`} /></div>;
            case 'insight':
                const widget = allWidgets.find(w => w.id === selectedPage.widgetId);
                return <div className="w-full h-full bg-card rounded-lg border overflow-hidden">{widget ? <DataProcessor widget={widget} /> : <div className="flex items-center justify-center h-full text-muted-foreground">Select a widget</div>}</div>;
            case 'layout':
                const layoutWidgets = (selectedPage.widgetIds || []).map(id => allWidgets.find(w => w.id === id)).filter((w): w is WidgetState => !!w);
                return <div className="w-full h-full bg-card rounded-lg border overflow-hidden p-2"><ResponsiveGridLayout layouts={selectedPage.layoutConfig} breakpoints={{ lg: 1200 }} cols={{ lg: 24 }} rowHeight={15} isDraggable={false} isResizable={false} className="layout h-full bg-grid">{layoutWidgets.map(w => <div key={w.id}><DataProcessor widget={w} /></div>)}</ResponsiveGridLayout></div>;
        }
    };
    
    const renderProperties = () => {
        if (!selectedPage) return null;
        return (
            <AnimatePresence mode="wait">
            <MotionDiv key={selectedPage.id} initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} className="space-y-4">
                <input type="text" value={selectedPage.title || ''} onChange={e => updateStory(s => ({...s, pages: s.pages.map(p => p.id === selectedPageId ? {...p, title: e.target.value} : p)}))} className={cn(inputClasses, 'text-lg font-bold')} />
                {selectedPage.type === 'title' && <input type="text" placeholder="Subtitle..." value={selectedPage.subtitle || ''} onChange={e => updateStory(s => ({...s, pages: s.pages.map(p => p.id === selectedPageId ? {...p, subtitle: e.target.value} : p)}))} className={inputClasses} />}
                {(selectedPage.type === 'insight' || selectedPage.type === 'text' || selectedPage.type === 'title') && <textarea value={selectedPage.annotation || ''} onChange={e => updateStory(s => ({...s, pages: s.pages.map(p => p.id === selectedPageId ? {...p, annotation: e.target.value} : p)}))} placeholder="Annotation or content..." className={cn(textareaClasses, "h-48")} />}
                {selectedPage.type === 'insight' && (
                     <div className="space-y-2">
                        {isAiReady && <Button size="sm" variant="outline" onClick={handleGenerateAnnotation} className="w-full"><Sparkle size={14}/> Generate annotation with AI</Button>}
                        <div className="flex items-center gap-2 p-1 bg-secondary rounded-lg"><button onClick={() => updateStory(s => ({...s, pages: s.pages.map(p => p.id === selectedPageId ? {...p, insightLayout: 'left'} : p)}))} aria-pressed={selectedPage.insightLayout !== 'right'} className={segmentClasses(selectedPage.insightLayout !== 'right')}>Left</button><button onClick={() => updateStory(s => ({...s, pages: s.pages.map(p => p.id === selectedPageId ? {...p, insightLayout: 'right'} : p)}))} aria-pressed={selectedPage.insightLayout === 'right'} className={segmentClasses(selectedPage.insightLayout === 'right')}>Right</button></div>
                    </div>
                )}
                <div className="pt-4 border-t"><h4 className="text-sm font-semibold text-muted-foreground mb-2">Presenter notes</h4><textarea value={selectedPage.presenterNotes || ''} onChange={e => updateStory(s => ({...s, pages: s.pages.map(p => p.id === selectedPageId ? {...p, presenterNotes: e.target.value} : p)}))} placeholder="Notes for the presenter (not visible on slide)..." className={cn(textareaClasses, "h-24")} /></div>
            </MotionDiv>
            </AnimatePresence>
        );
    };

    return (
        <div className="h-full flex flex-col bg-background text-foreground">
            <ViewHeader icon={<Pencil size={24} />} title="Edit story" showBackToDashboard={false}>
                <input type="text" value={story.title} onChange={e => updateStory(s => ({...s, title: e.target.value}))} className={cn(inputClasses, 'h-9 text-lg font-bold bg-transparent border-0 ring-0 focus-visible:ring-0 focus-visible:ring-offset-0')} />
                <div className="flex-grow"></div>
                <Button variant="outline" onClick={handleBack}><ArrowLeft size={16}/> Back</Button>
                <Button onClick={() => void handleSave()} disabled={isSaving}>{isSaving ? 'Saving...' : 'Save & close'}</Button>
            </ViewHeader>
            <div className="flex-grow grid grid-cols-1 lg:grid-cols-[280px,1fr,350px] min-h-0">
                <aside className="border-r border-border flex flex-col p-4 gap-4">
                    <Popover isOpen={isNewSlideMenuOpen} onClose={() => setIsNewSlideMenuOpen(false)} trigger={<Button className="w-full" onClick={() => setIsNewSlideMenuOpen(true)}><Plus/>Add slide</Button>} contentClassName="w-72 p-2">{({close}) => <NewSlideMenu onSelect={type => {addStoryPage(type); close();}} />}</Popover>
                    <div className="flex-grow overflow-y-auto space-y-2 -mr-2 pr-2">
                        <MotionReorder.Group axis="y" values={story.pages} onReorder={(pages: any) => updateStory(s => ({...s, pages}))} className="space-y-2">
                            {story.pages.map((page, index) => (
                                <MotionReorder.Item key={page.id} value={page} className="bg-card rounded-lg cursor-grab active:cursor-grabbing flex items-center group">
                                    <div className="p-3 text-muted-foreground"><span className="font-mono text-xs">{index+1}</span></div>
                                    <div className="flex-grow"><SlideThumbnail page={page} isSelected={selectedPageId === page.id} onSelect={() => setSelectedPageId(page.id)} /></div>
                                    <div className="p-1"><Button variant="ghost" size="icon" aria-label="Remove slide" className="h-7 w-7 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 no-hover:opacity-100" onClick={() => updateStory(s => ({...s, pages: s.pages.filter(p => p.id !== page.id)}))}><Trash size={14}/></Button></div>
                                </MotionReorder.Item>
                            ))}
                        </MotionReorder.Group>
                    </div>
                </aside>
                <div className="bg-secondary/30 p-6 flex items-center justify-center">{renderCanvas()}</div>
                <aside className="border-l border-border p-4 overflow-y-auto">{renderProperties()}</aside>
            </div>
             <SelectWidgetForStoryModal isOpen={isWidgetSelectorOpen} onClose={() => setWidgetSelectorOpen(false)} onSelect={widgetSelectorCallback} />
        </div>
    );
};

const EmptyState: FC = () => {
    const { openGenerateStoryModal, setEditingStory, isAiReady } = useDashboard();
    const { user: currentUser } = useAuth();

    const handleNewStory = () => {
        setEditingStory({ story: createEmptyStory(currentUser?.name) });
    };

    const containerVariants: Variants = {
        hidden: { opacity: 0 },
        visible: { opacity: 1, transition: { staggerChildren: 0.1 } },
    };

    const itemVariants: Variants = {
        hidden: { opacity: 0, y: 20 },
        visible: { opacity: 1, y: 0 },
    };
    
    return (
        <div className="flex-grow flex items-center justify-center text-center p-6 bg-secondary/30">
            <motion.div variants={containerVariants} initial="hidden" animate="visible" className="max-w-3xl">
                <motion.h2 variants={itemVariants} className="text-4xl font-bold font-display text-foreground">Present your charts as a story</motion.h2>
                <motion.p variants={itemVariants} className="mt-4 max-w-xl mx-auto text-muted-foreground">
                    Put your widgets on slides, write down what each one shows, and present them full screen.
                </motion.p>
                <motion.div variants={itemVariants} className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-6 text-left">
                    <div className="bg-card p-4 rounded-lg border border-border">
                        <PencilLine className="text-primary mb-2" />
                        <h4 className="font-semibold">Add context</h4>
                        <p className="text-xs text-muted-foreground">Write annotations for each visualization to explain key findings.</p>
                    </div>
                    <div className="bg-card p-4 rounded-lg border border-border">
                        <Presentation className="text-primary mb-2" />
                        <h4 className="font-semibold">Narrative flow</h4>
                        <p className="text-xs text-muted-foreground">Arrange your widgets in a logical sequence to tell a clear story.</p>
                    </div>
                     <div className="bg-card p-4 rounded-lg border border-border">
                        <Share2 className="text-primary mb-2" />
                        <h4 className="font-semibold">Present & share</h4>
                        <p className="text-xs text-muted-foreground">Enter presentation mode for a clean, full-screen experience.</p>
                    </div>
                </motion.div>
                 <motion.div variants={itemVariants} className="mt-10 flex items-center justify-center gap-4">
                    {isAiReady && <Button size="lg" onClick={openGenerateStoryModal}><Sparkle size={18}/> Generate with AI</Button>}
                    <Button size="lg" variant="outline" onClick={handleNewStory}><Plus size={18} /> New story</Button>
                </motion.div>
            </motion.div>
        </div>
    );
};


const StoryListView: FC<{ onEdit: (story: Story) => void, onPresent: (story: Story) => void }> = ({ onEdit, onPresent }) => {
    const { stories, setEditingStory, removeStory, exportStory, openGenerateStoryModal, openConfirmationModal, isAiReady } = useDashboard();
    const { user: currentUser } = useAuth();
    
    const handleNewStory = () => {
        setEditingStory({ story: createEmptyStory(currentUser?.name) });
    };

    if (stories.length === 0) {
        return (
            <div className="h-full flex flex-col">
                <ViewHeader icon={<BookOpen size={24} />} title="Stories" showBackToDashboard={true} />
                <EmptyState />
            </div>
        );
    }
    
    return (
        <div className="h-full flex flex-col">
            <ViewHeader icon={<BookOpen size={24} />} title="Stories" showBackToDashboard={true}>
                {isAiReady && <Button variant="outline" onClick={openGenerateStoryModal}><Sparkle size={16}/> Generate with AI</Button>}
                <Button onClick={handleNewStory}><Plus size={16} /> New story</Button>
            </ViewHeader>
            <div className="flex-grow p-6 overflow-y-auto bg-secondary/30">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                    {stories.map(story => (
                         <div key={story.id} className="bg-card rounded-xl border flex flex-col">
                             <div className="p-4 flex-grow">
                                 <h3 className="font-bold text-lg text-foreground">{story.title}</h3>
                                 <p className="text-sm text-muted-foreground mt-1">{story.description}</p>
                                 <p className="text-xs text-muted-foreground mt-4">{story.pages.length} {story.pages.length === 1 ? 'slide' : 'slides'}</p>
                             </div>
                             <div className="p-3 border-t border-border flex items-center justify-between">
                                 <Button variant="default" size="sm" onClick={() => onPresent(story)}><Presentation size={14}/> Present</Button>
                                 <div className="flex items-center">
                                     <Button variant="ghost" size="icon" title="Save as PowerPoint" aria-label={`Save ${story.title} as PowerPoint`} className="mr-1 h-8 w-8" disabled={story.pages.length === 0} onClick={() => void exportStory(story)}><Download size={14}/></Button>
                                     <Button variant="secondary" size="sm" onClick={() => onEdit(story)}><Pencil size={14}/> Edit</Button>
                                     <Button variant="ghost" size="icon" aria-label="Delete story" className="h-8 w-8 ml-1" onClick={() => openConfirmationModal({title:"Delete story?", message:`Are you sure you want to delete "${story.title}"?`, onConfirm:() => removeStory(story.id) })}><Trash size={14}/></Button>
                                 </div>
                             </div>
                         </div>
                    ))}
                </div>
            </div>
        </div>
    );
};

export const DataStoryView: FC = () => {
    const { editingStory, setEditingStory } = useDashboard();
    const [presentingStory, setPresentingStory] = useState<Story | null>(null);

    if (presentingStory) {
        return <StoryPresenter story={presentingStory} onClose={() => setPresentingStory(null)} />;
    }

    if (editingStory) {
        return <StoryEditor onBack={() => setEditingStory(null)} />;
    }

    return <StoryListView onEdit={(story) => setEditingStory({ story })} onPresent={setPresentingStory} />;
};
