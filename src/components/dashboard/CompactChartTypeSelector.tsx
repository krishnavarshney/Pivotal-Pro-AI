import { FC } from 'react';
import { ChartType } from '../../utils/types';
import { CHART_CHOICES } from '../../utils/chartShelves';
import { ChartIcon } from '../ui/chartIcons';

export const CompactChartTypeSelector: FC<{
    currentType: ChartType;
    onChange: (type: ChartType) => void;
    onClose: () => void;
}> = ({ currentType, onChange, onClose }) => {
    return (
        <div className="grid grid-cols-4 gap-2">
            {CHART_CHOICES
                .filter(t => t !== ChartType.TABLE && t !== ChartType.KPI)
                .map(type => (
                    <button
                        key={type}
                        type="button"
                        aria-pressed={currentType === type}
                        onClick={() => { onChange(type); onClose(); }}
                        className={`flex flex-col items-center justify-center p-2 rounded-lg transition-colors text-foreground ${currentType === type ? 'bg-primary/10 text-primary ring-1 ring-inset ring-primary' : 'hover:bg-accent'}`}
                        title={type}
                    >
                        <ChartIcon type={type} />
                        <span className="text-xs mt-1">{type}</span>
                    </button>
                ))
            }
        </div>
    );
};
