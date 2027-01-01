import { FC } from 'react';
import _ from 'lodash';
import { useDashboard } from '../../../contexts/DashboardProvider';
import { DataProcessor } from '../../common/DataProcessor';
import { EmptyState } from '../../arc/EmptyState';
import { Eye } from 'lucide-react';

export const LivePreviewPanel: FC = () => {
    const { editingWidgetState } = useDashboard();

    if (!editingWidgetState || (_.isEmpty(editingWidgetState.shelves.rows) && _.isEmpty(editingWidgetState.shelves.columns) && _.isEmpty(editingWidgetState.shelves.values))) {
        return (
            <div className="w-full h-full flex items-center justify-center">
                <EmptyState icon={<Eye size={28} />} title="Nothing to preview yet">Pick fields first. Your widget then shows here.</EmptyState>
            </div>
        );
    }
    return (
        <div className="w-full h-full p-4 overflow-auto bg-card">
            <DataProcessor widget={editingWidgetState} />
        </div>
    );
};