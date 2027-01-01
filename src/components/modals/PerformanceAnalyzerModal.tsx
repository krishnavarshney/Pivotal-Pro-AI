import { FC } from 'react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { EmptyState } from '../arc/EmptyState';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogOverlay } from '../ui/Dialog';
import { Timer } from 'lucide-react';

export const PerformanceAnalyzerModal: FC = () => {
    const {
        isPerformanceAnalyzerOpen,
        closePerformanceAnalyzer,
        activePage,
        performanceTimings
    } = useDashboard();

    if (!isPerformanceAnalyzerOpen || !activePage) return null;

    return (
        <Dialog open={isPerformanceAnalyzerOpen} onOpenChange={closePerformanceAnalyzer}>
            <DialogOverlay />
            <DialogContent className="max-w-xl">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <Timer size={20} /> Performance analyzer
                    </DialogTitle>
                </DialogHeader>
                <div className="p-6 max-h-[60vh] overflow-y-auto space-y-3">
                    {activePage.widgets.map(widget => {
                        const time = performanceTimings.get(widget.id);
                        return (
                            <div key={widget.id} className="flex justify-between items-center p-3 bg-secondary rounded-lg">
                                <span className="font-medium text-foreground">{widget.title}</span>
                                <span className="font-mono text-sm text-primary font-semibold">
                                    {time !== undefined ? `${time.toFixed(0)} ms` : 'N/A'}
                                </span>
                            </div>
                        );
                    })}
                     {activePage.widgets.length === 0 && <EmptyState isSmall title="No widgets on this page">Times appear here once the page has a chart.</EmptyState>}
                </div>
            </DialogContent>
        </Dialog>
    );
};
