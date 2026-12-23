import { v4 as newId } from 'uuid';
import { FieldTypeIcon } from '../components/ui/FieldTypeIcon';
import React, { useState, useEffect, useMemo, useRef, useLayoutEffect, FC } from 'react';
import _ from 'lodash';
import { motion } from 'framer-motion';
import { useDrag, useDrop } from 'react-dnd';
import { JoinPanel } from '../components/data/JoinPanel';
import { areLinked } from '../utils/dataProcessing/blending';
import { Database, Share2, GitBranch, Trash2 } from 'lucide-react';
import { useDashboard } from '../contexts/DashboardProvider';
import { notificationService } from '../services/notificationService';
import { Relationship, DataSource, Field, DND_ITEM_TYPE, RelationshipFieldDragItem } from '../utils/types';
import { Button } from '../components/ui/Button';
import { Sheet, SheetContent } from '../components/ui/Sheet';
import { cn } from '../components/ui/utils';
import { DataHeader } from '../components/common/DataHeader';
import { useSidebar } from '../components/ui/sidebar.tsx';
import { HelpIcon } from '../components/ui/HelpIcon';

const JOIN_COLORS = [ '#4A47E5', '#00A8B5', '#F7B801', '#E54F6D', '#7A54C7', '#34D399', '#F97316' ];

// --- Sidebar ---
const ModelerSidebarContent: FC<{
    allSources: DataSource[];
    canvasSourceIds: string[];
    onAddSource: (id: string) => void;
}> = ({ allSources, canvasSourceIds, onAddSource }) => (
    <>
        <div className="p-4 border-b border-border flex-shrink-0">
            <h3 className="text-base font-bold text-foreground">Sources</h3>
            <p className="text-sm text-muted-foreground">Add sources to the canvas to join them.</p>
        </div>
        <div className="flex-grow overflow-y-auto">
            {allSources.map((source: DataSource) => (
                <div key={source.id} className="flex items-center justify-between p-3 border-b border-border last:border-b-0">
                    <div className="flex items-center gap-2 truncate">
                        <Database size={16} className="text-primary flex-shrink-0" />
                        <span className="font-semibold text-foreground truncate">{source.name}</span>
                    </div>
                    <Button variant="secondary" size="sm" onClick={() => onAddSource(source.id)} disabled={canvasSourceIds.includes(source.id)}>
                        {canvasSourceIds.includes(source.id) ? 'Added' : 'Add'}
                    </Button>
                </div>
            ))}
        </div>
    </>
);

const ModelerSidebar: FC<{
    allSources: DataSource[];
    canvasSourceIds: string[];
    onAddSource: (id: string) => void;
}> = ({ allSources, canvasSourceIds, onAddSource }) => {
    return (
        <aside className="w-[300px] flex-shrink-0 bg-background border-r border-border flex flex-col">
            <ModelerSidebarContent allSources={allSources} canvasSourceIds={canvasSourceIds} onAddSource={onAddSource} />
        </aside>
    );
}

// --- Canvas Components ---
const JoinLine: FC<{ rel: Relationship; color: string; fieldRefs: React.MutableRefObject<Map<string, HTMLDivElement | null>>; canvasRef: React.RefObject<HTMLDivElement | null>; isSelected: boolean; onSelect: () => void; }> = ({ rel, color, fieldRefs, canvasRef, isSelected, onSelect }) => {
    const [path, setPath] = useState('');

    useLayoutEffect(() => {
        const calculatePath = () => {
            const refA = fieldRefs.current.get(`${rel.sourceAId}:${rel.fieldA}`);
            const refB = fieldRefs.current.get(`${rel.sourceBId}:${rel.fieldB}`);
            const canvasEl = canvasRef.current;

            if (refA && refB && canvasEl) {
                const canvasRect = canvasEl.getBoundingClientRect();
                const rectA = refA.getBoundingClientRect();
                const rectB = refB.getBoundingClientRect();
                
                const x1 = (rectA.left < rectB.left ? rectA.right : rectA.left) - canvasRect.left + canvasEl.scrollLeft;
                const y1 = rectA.top - canvasRect.top + rectA.height / 2 + canvasEl.scrollTop;
                const x2 = (rectA.left < rectB.left ? rectB.left : rectB.right) - canvasRect.left + canvasEl.scrollLeft;
                const y2 = rectB.top - canvasRect.top + rectB.height / 2 + canvasEl.scrollTop;
                
                setPath(`M${x1},${y1} C${x1 + 60},${y1} ${x2 - 60},${y2} ${x2},${y2}`);
            }
        };

        const debouncedCalculatePath = _.debounce(calculatePath, 50);
        
        calculatePath();

        window.addEventListener('resize', debouncedCalculatePath);
        return () => {
            window.removeEventListener('resize', debouncedCalculatePath);
            debouncedCalculatePath.cancel();
        };
    });

    return (
        <g onClick={onSelect} className="cursor-pointer" style={{ pointerEvents: 'stroke' }}>
            <path d={path} stroke="transparent" strokeWidth="12" fill="none" />
            <path d={path} stroke={color} strokeWidth={isSelected ? 4 : 2.5} fill="none" className="transition-all" />
        </g>
    );
};

const DataSourceNode: FC<{ source: DataSource; onRemove: (id: string) => void; onFieldDrop: (source: RelationshipFieldDragItem, target: { sourceId: string; fieldName: string; }) => void; onFieldDropOnNode: (source: RelationshipFieldDragItem, targetSourceId: string) => void; fieldRefs: React.MutableRefObject<Map<string, HTMLDivElement | null>>; fieldColors: Map<string, string>; }> = ({ source, onRemove, onFieldDrop, onFieldDropOnNode, fieldRefs, fieldColors }) => {
    const { dataModelerLayout, setDataModelerLayout } = useDashboard();
    const layout = dataModelerLayout[source.id] || { x: 50, y: 50, width: 280, height: 400 };
    const MotionDiv = motion.div as any;

    const [{ isDragging }, drag] = useDrag(() => ({
        type: `NODE_${source.id}`, item: { id: source.id },
        end: (_item, monitor) => {
            const delta = monitor.getDifferenceFromInitialOffset();
            if (delta) {
                setDataModelerLayout(p => {
                    const currentLayout = p[source.id] || { x: 50, y: 50, width: 280, height: 400 };
                    return {
                        ...p,
                        [source.id]: {
                            ...currentLayout,
                            x: currentLayout.x + delta.x,
                            y: currentLayout.y + delta.y,
                        },
                    };
                });
            }
        },
        collect: monitor => ({ isDragging: !!monitor.isDragging() }),
    }), [source.id, setDataModelerLayout]);
    
    const [{ isOverNode, canDropNode }, dropNode] = useDrop(() => ({
        accept: DND_ITEM_TYPE.RELATIONSHIP_FIELD,
        // A field in this box may have taken the drop already
        drop: (item: RelationshipFieldDragItem, monitor) => { if (!monitor.didDrop()) onFieldDropOnNode(item, source.id); },
        canDrop: (item: RelationshipFieldDragItem) => item.sourceId !== source.id,
        collect: monitor => ({
            isOverNode: !!monitor.isOver({ shallow: true }),
            canDropNode: monitor.canDrop(),
        }),
    }), [source.id, onFieldDropOnNode]);

    const combinedRef = (el: HTMLDivElement | null) => {
        drag(el);
        dropNode(el);
    };

    const allFields = [...source.fields.dimensions, ...source.fields.measures];

    return (
        <MotionDiv ref={combinedRef} style={{ top: layout.y, left: layout.x, width: layout.width, height: layout.height, opacity: isDragging ? 0.7 : 1 }} className={cn("absolute bg-card rounded-lg border border-border flex flex-col group/node", isOverNode && canDropNode && "ring-2 ring-primary ring-offset-4 ring-offset-background transition-all duration-200")}>
            <header className="p-2.5 font-bold text-sm bg-secondary text-foreground rounded-t-lg cursor-move flex items-center justify-between flex-shrink-0">
                <div className="flex items-center gap-2 truncate"><Database size={16} /> {source.name}</div>
                <button onClick={() => onRemove(source.id)} className="p-1 rounded-md hover:bg-black/10 dark:hover:bg-white/10 opacity-0 group-hover/node:opacity-100 focus-visible:opacity-100 no-hover:opacity-100 transition-opacity" aria-label={`Remove ${source.name} from canvas`}><Trash2 size={14} /></button>
            </header>
            <div className="flex-grow text-sm overflow-y-auto" tabIndex={0} role="region" aria-label={`Fields of ${source.name}`}>
                {allFields.map(field => (
                    <FieldRow key={field.name} source={source} field={field} onDrop={onFieldDrop} fieldRefs={fieldRefs} color={fieldColors.get(`${source.id}:${field.simpleName}`)} />
                ))}
            </div>
        </MotionDiv>
    );
};

const FieldRow: FC<{ source: DataSource; field: Field; onDrop: (source: RelationshipFieldDragItem, target: { sourceId: string; fieldName: string; }) => void; fieldRefs: React.MutableRefObject<Map<string, HTMLDivElement | null>>; color?: string; }> = ({ source, field, onDrop, fieldRefs, color }) => {
    const [, drag] = useDrag(() => ({ type: DND_ITEM_TYPE.RELATIONSHIP_FIELD, item: { sourceId: source.id, sourceName: source.name, fieldName: field.simpleName } as RelationshipFieldDragItem }), [source.id, source.name, field.simpleName]);
    const [{ isOver }, drop] = useDrop(() => ({ accept: DND_ITEM_TYPE.RELATIONSHIP_FIELD, drop: (item: RelationshipFieldDragItem) => onDrop(item, { sourceId: source.id, fieldName: field.simpleName }), collect: monitor => ({ isOver: !!monitor.isOver() }) }), [source.id, field.simpleName, onDrop]);

    const combinedRef = (el: HTMLDivElement | null) => {
        drag(drop(el));
        fieldRefs.current.set(`${source.id}:${field.simpleName}`, el);
    };

    return (
        <div ref={combinedRef} style={{ backgroundColor: color }} className={`cursor-grab flex items-center justify-between p-2.5 border-b border-border last:border-b-0 ${isOver ? 'bg-primary/10' : ''} ${color ? 'text-primary-foreground font-semibold' : 'hover:bg-accent'}`}>
            <div className="flex items-center gap-2 truncate">
                <FieldTypeIcon type={field.type} size={14} className={color ? 'text-white/80 dark:text-white/80' : undefined} />
                <span className="truncate">{field.simpleName}</span>
            </div>
            <div className="w-5 h-5 flex items-center justify-center">
                <div className={`w-2.5 h-2.5 rounded-full ring-4 ring-transparent transition-all ${color ? 'bg-white/50 hover:bg-white' : 'bg-muted-foreground hover:bg-primary hover:ring-primary/20'}`} />
            </div>
        </div>
    );
}

// --- Main View ---
export const DataModelerView: FC = () => {
    // With the names from Clean, because the join runs on the cleaned rows
    const { transformedSources: sources, relationships, setRelationships, dataModelerLayout, setDataModelerLayout, openConfirmationModal, describeLossWithout } = useDashboard();
    const [selectedRelationshipId, setSelectedRelationshipId] = useState<string | null>(null);
    const canvasRef = useRef<HTMLDivElement>(null);
    const fieldRefs = useRef(new Map<string, HTMLDivElement | null>());
    const { isMobile } = useSidebar();
    const [isSourcesOpen, setSourcesOpen] = useState(false);
    const [isInspectorOpen, setInspectorOpen] = useState(false);

    const canvasSourceIds = useMemo(() => Object.keys(dataModelerLayout), [dataModelerLayout]);
    
    useEffect(() => {
        if (isMobile && selectedRelationshipId) {
            setInspectorOpen(true);
        }
    }, [isMobile, selectedRelationshipId]);

    useEffect(() => {
        if(Object.keys(dataModelerLayout).length === 0 && sources.size > 0) {
            const initialLayout: typeof dataModelerLayout = {};
            Array.from(sources.keys()).slice(0,2).forEach((id, i) => {
                initialLayout[id] = { x: 50 + i * 280, y: 50, width: 220, height: 400 };
            });
            setDataModelerLayout(initialLayout);
        }
    }, [sources, dataModelerLayout, setDataModelerLayout]);

    const handleAddSourceToCanvas = (id: string) => {
        if (!dataModelerLayout[id]) {
            setDataModelerLayout(p => ({ ...p, [id]: { x: 50 + Object.keys(p).length * 280, y: 50, width: 220, height: 400 } }));
        }
        if (isMobile) setSourcesOpen(false);
    };

    const addJoin = (join: Omit<Relationship, 'id'>) => {
        const nameOf = (id: string) => sources.get(id)?.name;
        if (areLinked(relationships, join.sourceAId, join.sourceBId)) {
            notificationService.error(`${nameOf(join.sourceAId)} and ${nameOf(join.sourceBId)} are joined already. Change or remove that join instead.`);
            return;
        }
        const id = newId();
        setRelationships(prev => [...prev, { ...join, id }]);
        handleAddSourceToCanvas(join.sourceAId);
        handleAddSourceToCanvas(join.sourceBId);
        setSelectedRelationshipId(id);
        notificationService.success(`Joined ${nameOf(join.sourceAId)} and ${nameOf(join.sourceBId)} on ${join.fieldA}.`);
    };

    /** Asks when widgets need the join. */
    const removeJoin = ({ id }: Relationship) => {
        const remove = () => setRelationships(prev => prev.filter(join => join.id !== id));
        const loss = describeLossWithout({ joinIds: [id] });
        if (!loss) return remove();
        openConfirmationModal({ title: 'Remove this join?', message: loss, confirmLabel: 'Remove', onConfirm: remove });
    };

    const handleRemoveSourceFromCanvas = (id: string) => {
        const joins = relationships.filter(join => join.sourceAId === id || join.sourceBId === id);
        const hide = () => setDataModelerLayout(p => _.omit(p, id));
        if (joins.length === 0) return hide();
        const loss = describeLossWithout({ joinIds: joins.map(join => join.id) });
        openConfirmationModal({
            title: `Take ${sources.get(id)?.name} off the canvas?`,
            message: `This also removes ${joins.length === 1 ? 'its join' : `its ${joins.length} joins`}. ${loss}`.trim(),
            confirmLabel: 'Remove',
            onConfirm: () => {
                setRelationships(prev => prev.filter(join => !joins.includes(join)));
                hide();
            },
        });
    };

    const handleDropOnField = (source: RelationshipFieldDragItem, target: { sourceId: string; fieldName: string }) => {
        if (source.sourceId !== target.sourceId) addJoin({ sourceAId: source.sourceId, fieldA: source.fieldName, sourceBId: target.sourceId, fieldB: target.fieldName, type: 'inner' });
    };

    const handleDropOnNode = (source: RelationshipFieldDragItem, targetSourceId: string) => {
        const target = sources.get(targetSourceId);
        if (!target || source.sourceId === targetSourceId) return;
        if ([...target.fields.dimensions, ...target.fields.measures].some(field => field.simpleName === source.fieldName)) {
            handleDropOnField(source, { sourceId: targetSourceId, fieldName: source.fieldName });
        } else {
            notificationService.info(`${target.name} has no field called "${source.fieldName}". Drop it on the field that matches.`);
        }
    };

    const onUpdateRelationship = (id: string, updates: Partial<Relationship>) => setRelationships(prev => prev.map(r => r.id === id ? { ...r, ...updates } : r));

    const canvasSources = useMemo(() => Array.from(sources.values()).filter((ds: DataSource) => canvasSourceIds.includes(ds.id)), [sources, canvasSourceIds]);

    const joinPanel = {
        sources, relationships, onAdd: addJoin, onUpdate: onUpdateRelationship, onRemove: removeJoin,
        selected: relationships.find(r => r.id === selectedRelationshipId),
        onSelect: setSelectedRelationshipId,
    };

    const { relationshipColors, fieldJoinColors } = useMemo(() => {
        const relColors = new Map<string, string>();
        const fieldColors = new Map<string, string>();
        relationships.forEach((rel, i) => {
            const color = JOIN_COLORS[i % JOIN_COLORS.length];
            relColors.set(rel.id, color);
            fieldColors.set(`${rel.sourceAId}:${rel.fieldA}`, color);
            fieldColors.set(`${rel.sourceBId}:${rel.fieldB}`, color);
        });
        return { relationshipColors: relColors, fieldJoinColors: fieldColors };
    }, [relationships]);
    
    return (
        <div className="h-full flex flex-col bg-secondary/30">
            <DataHeader>
                 <HelpIcon helpText="Join two sources in the panel, or drag a field of one onto the matching field of the other. Click a line to change or remove a join." />
                 {isMobile && (
                    <div className="flex items-center gap-2">
                        <Button variant="outline" size="icon" aria-label="Sources" onClick={() => setSourcesOpen(true)}><Database size={16}/></Button>
                        <Button variant="outline" size="icon" aria-label="Joins" onClick={() => setInspectorOpen(true)}><GitBranch size={16}/></Button>
                    </div>
                )}
            </DataHeader>
            <div className="flex-grow flex min-h-0">
                {!isMobile && <ModelerSidebar allSources={Array.from(sources.values())} canvasSourceIds={canvasSourceIds} onAddSource={handleAddSourceToCanvas} />}
                {isMobile && (
                    <Sheet open={isSourcesOpen} onOpenChange={setSourcesOpen}>
                        <SheetContent side="left" className="w-[300px] p-0 flex flex-col">
                           <ModelerSidebarContent allSources={Array.from(sources.values())} canvasSourceIds={canvasSourceIds} onAddSource={handleAddSourceToCanvas} />
                        </SheetContent>
                    </Sheet>
                )}
                <div ref={canvasRef} className="flex-grow relative overflow-auto bg-grid">
                    {canvasSources.length === 0 ? (
                        <div className="w-full h-full flex items-center justify-center">
                            <div className="text-center p-8 bg-card rounded-lg">
                                 <Share2 size={48} className="mx-auto text-primary" strokeWidth={1} />
                                <h2 className="mt-4 text-xl font-bold font-display text-foreground">No sources on the canvas</h2>
                                <p className="mt-2 max-w-sm mx-auto text-muted-foreground">Add two sources from the Sources list to see how they fit together.</p>
                            </div>
                        </div>
                    ) : (
                        <>
                            {canvasSources.map((ds: DataSource) => (
                                <DataSourceNode key={ds.id} source={ds} onRemove={handleRemoveSourceFromCanvas} onFieldDrop={handleDropOnField} onFieldDropOnNode={handleDropOnNode} fieldRefs={fieldRefs} fieldColors={fieldJoinColors} />
                            ))}
                            <svg className="absolute top-0 left-0 w-full h-full pointer-events-none" style={{ minWidth: 2000, minHeight: 2000 }}>
                                {relationships.map(rel => (
                                    <JoinLine key={rel.id} rel={rel} color={relationshipColors.get(rel.id) || '#94a3b8'} fieldRefs={fieldRefs} canvasRef={canvasRef} isSelected={selectedRelationshipId === rel.id} onSelect={() => setSelectedRelationshipId(rel.id)} />
                                ))}
                            </svg>
                        </>
                    )}
                </div>
                {!isMobile && <JoinPanel {...joinPanel} className="w-[350px] flex-shrink-0 border-l border-border" />}
                {isMobile && (
                    <Sheet open={isInspectorOpen} onOpenChange={setInspectorOpen}>
                        <SheetContent side="right" className="w-[350px] max-w-[95vw] p-0 flex flex-col">
                            <JoinPanel {...joinPanel} className="flex-1" />
                        </SheetContent>
                    </Sheet>
                )}
            </div>
        </div>
    );
};