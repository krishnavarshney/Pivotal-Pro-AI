import { FC } from 'react';
import { useDashboard } from '../../../contexts/DashboardProvider';
import { DataProcessor } from '../../common/DataProcessor';
import { EmptyState } from '../../arc/EmptyState';
import { hasFields } from '../../../utils/chartShelves';
import { MousePointerClick } from 'lucide-react';

export const LivePreviewPanel: FC = () => {
    const { editingWidgetState } = useDashboard();

    if (!editingWidgetState || !hasFields(editingWidgetState)) {
        return (
            <div className="w-full h-full flex items-center justify-center">
                <EmptyState icon={<MousePointerClick size={28} />} title="Pick your fields">Tick a category, such as a region, and a number, such as sales. The chart builds itself.</EmptyState>
            </div>
        );
    }
    return (
        <div className="w-full h-full p-4 overflow-auto bg-card">
            <DataProcessor widget={editingWidgetState} />
        </div>
    );
};