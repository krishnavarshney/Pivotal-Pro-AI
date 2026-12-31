import { useState, FC } from 'react';
import { ChevronDown as CaretDown } from 'lucide-react';
import { ChartType } from '../../utils/types';
import { CHART_CHOICES } from '../../utils/chartShelves';
import { ChartIcon } from './chartIcons';
import { Popover } from './Popover';
import { cn, inputClasses } from './utils';

export const ChartTypeSelector: FC<{
    chartType: ChartType;
    onChartTypeChange: (type: ChartType) => void;
}> = ({ chartType, onChartTypeChange }) => {
    const [isOpen, setIsOpen] = useState(false);

    return (
        <Popover
            isOpen={isOpen}
            onClose={() => setIsOpen(false)}
            trigger={
                <button
                    type="button"
                    onClick={() => setIsOpen(!isOpen)}
                    className={cn("w-full flex items-center justify-between text-left", inputClasses)}
                >
                    <div className="flex items-center gap-2">
                        <ChartIcon type={chartType} />
                        <span>{chartType}</span>
                    </div>
                    <CaretDown size={16} className="text-muted-foreground" />
                </button>
            }
            contentClassName="w-[var(--radix-popover-trigger-width)] p-2 grid grid-cols-3 gap-2"
        >
            {({ close }) => CHART_CHOICES.map(type => (
                <button
                    key={type}
                    type="button"
                    aria-pressed={chartType === type}
                    onClick={() => { onChartTypeChange(type); close(); }}
                    className={`flex flex-col items-center justify-center p-2 rounded-lg transition-colors text-foreground ${chartType === type ? 'bg-primary/10 text-primary ring-1 ring-inset ring-primary' : 'hover:bg-accent'}`}
                    title={type}
                >
                    <ChartIcon type={type} />
                    <span className="text-xs mt-1">{type}</span>
                </button>
            ))}
        </Popover>
    );
};
