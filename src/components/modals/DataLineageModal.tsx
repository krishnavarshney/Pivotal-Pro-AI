import { describeStep, stepName } from '../../utils/describeStep';
import { FC, ReactNode } from 'react';
import * as _ from 'lodash-es';
import { useDashboard } from '../../contexts/DashboardProvider';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogOverlay } from '../ui/Dialog';
import { Badge } from '../ui/Badge';
import { Database, Filter as Funnel, GitBranch, Puzzle as PuzzlePiece, Share2 as ShareNetwork, Table } from 'lucide-react';
import { describeFilter } from '../../utils/describeFilter';
import { Transformation } from '../../utils/types';

const LineageNode: FC<{ icon: ReactNode; title: string; children: ReactNode; }> = ({ icon, title, children }) => (
    <div className="bg-card rounded-lg border">
        <div className="p-3 border-b flex items-center gap-3 bg-secondary/50 rounded-t-lg">
            <span className="text-primary">{icon}</span>
            <h3 className="font-semibold text-foreground">{title}</h3>
        </div>
        <div className="p-4 text-sm space-y-2">
            {children}
        </div>
    </div>
);

const LineageConnector: FC = () => (
    <div className="h-8 w-px bg-border mx-auto my-2"></div>
);

export const DataLineageModal: FC = () => {
    const {
        dataLineageModalState,
        closeDataLineageModal,
        activePage,
        dataSources,
        getWidgetDataset,
        getTransformationsForSource,
        relationships,
        globalFilters,
        crossFilter
    } = useDashboard();

    const { isOpen, widgetId } = dataLineageModalState;
    if (!isOpen || !widgetId || !activePage) return null;

    const widget = activePage.widgets.find(w => w.id === widgetId);
    if (!widget) return null;

    // Every field name starts with the name of its source, and that name can hold dots of its own
    const names = Object.values(widget.shelves).flatMap(shelf => (shelf || []).map(pill => pill.name));
    const widgetSources = (getWidgetDataset(widget).dataset?.sources ?? []).filter(source => names.some(name => name.startsWith(`${source.name}.`)));
    const widgetSourceIds = widgetSources.map(source => source.id);

    const relevantTransforms = widgetSourceIds.flatMap(id => getTransformationsForSource(id));
    const relevantRelationships = relationships.filter(rel => widgetSourceIds.includes(rel.sourceAId) || widgetSourceIds.includes(rel.sourceBId));
    // The chart that was clicked is not filtered by the click
    const applied = crossFilter?.sourceWidgetId === widget.id ? null : crossFilter;
    const allFilters = [...globalFilters, ...(applied ? [applied.filter] : []), ...(widget.shelves.filters || [])];

    return (
        <Dialog open={isOpen} onOpenChange={closeDataLineageModal}>
            <DialogOverlay />
            <DialogContent className="max-w-2xl">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <ShareNetwork size={20} /> Where the data comes from: {widget.title}
                    </DialogTitle>
                </DialogHeader>
                <div className="p-6 max-h-[70vh] overflow-y-auto space-y-4">
                    
                    <LineageNode icon={<Database size={20} />} title="Sources">
                        {widgetSources.length > 0 ? widgetSources.map(ds => ds && (
                            <div key={ds.id}><Badge variant="secondary">{ds.name}</Badge></div>
                        )) : <p className="text-muted-foreground">No direct data sources found.</p>}
                    </LineageNode>
                    <LineageConnector />

                    <LineageNode icon={<PuzzlePiece size={20} />} title="Cleaning steps">
                        {relevantTransforms.length > 0 ? relevantTransforms.map((t: Transformation) => (
                            <div key={t.id}><Badge>{stepName(t)}</Badge> <span className="text-sm text-muted-foreground">{describeStep(t)}</span></div>
                        )) : <p className="text-muted-foreground">No cleaning steps.</p>}
                    </LineageNode>
                    <LineageConnector />
                    
                    <LineageNode icon={<GitBranch size={20} />} title="Joins">
                        {relevantRelationships.length > 0 ? relevantRelationships.map(rel => (
                            <div key={rel.id} className="flex items-center flex-wrap gap-2">
                                <Badge variant="secondary">{dataSources.get(rel.sourceAId)?.name}</Badge>
                                <span className="mx-2 font-mono text-xs">{rel.type}</span>
                                <Badge variant="secondary">{dataSources.get(rel.sourceBId)?.name}</Badge>
                            </div>
                        )) : <p className="text-muted-foreground">No joins yet.</p>}
                    </LineageNode>
                    <LineageConnector />

                    <LineageNode icon={<Funnel size={20} />} title="Filters applied">
                        {globalFilters.map(f => <div key={f.id} className="flex items-center gap-2"><Badge>Page:</Badge> <span>{f.simpleName} {describeFilter(f)}</span></div>)}
                        {applied && <div className="flex items-center gap-2"><Badge>Clicked chart:</Badge> <span>{applied.filter.simpleName} {describeFilter(applied.filter)}</span></div>}
                        {(widget.shelves.filters || []).map(f => <div key={f.id} className="flex items-center gap-2"><Badge>This widget:</Badge> <span>{f.simpleName} {describeFilter(f)}</span></div>)}
                        {allFilters.length === 0 && <p className="text-muted-foreground">No filters applied.</p>}
                    </LineageNode>
                    <LineageConnector />
                    
                     <LineageNode icon={<Table size={20} />} title="Final widget">
                        <div><Badge variant="outline">{widget.title}</Badge></div>
                        <p className="text-muted-foreground">Type: {widget.chartType}</p>
                    </LineageNode>
                </div>
            </DialogContent>
        </Dialog>
    );
};