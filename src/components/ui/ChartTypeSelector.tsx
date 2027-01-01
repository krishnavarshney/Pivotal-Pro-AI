import { useState, FC } from 'react';
import { Ellipsis } from 'lucide-react';
import { ChartType } from '../../utils/types';
import { CHART_CHOICES } from '../../utils/chartShelves';
import { ChartIcon } from './chartIcons';
import { Popover } from './Popover';
import { cn } from './utils';

const TILE = 'flex h-16 w-full flex-col items-center justify-center gap-1 rounded-lg text-xs transition-colors';

/** The charts that fit as buttons, and all others behind one more. The chosen one is always in sight. */
export const ChartTypeSelector: FC<{
    chartType: ChartType;
    suggestions: ChartType[];
    onChartTypeChange: (type: ChartType) => void;
}> = ({ chartType, suggestions, onChartTypeChange }) => {
    const [isOpen, setIsOpen] = useState(false);
    const shown = suggestions.includes(chartType) ? suggestions : [chartType, ...suggestions.slice(0, 3)];
    const tile = (type: ChartType, close?: () => void) => (
        <button
            key={type}
            type="button"
            aria-pressed={chartType === type}
            onClick={() => { onChartTypeChange(type); close?.(); }}
            className={cn(TILE, chartType === type ? 'bg-primary/10 text-primary ring-1 ring-inset ring-primary' : 'text-foreground hover:bg-accent')}
        >
            <ChartIcon type={type} />
            {type}
        </button>
    );

    return (
        <div role="group" aria-label="Chart" className="grid grid-cols-5 gap-1.5 [&>.inline-block]:block">
            {shown.map(type => tile(type))}
            <Popover
                isOpen={isOpen}
                onClose={() => setIsOpen(false)}
                align="right"
                trigger={<button type="button" onClick={() => setIsOpen(!isOpen)} className={cn(TILE, 'text-muted-foreground hover:bg-accent')}><Ellipsis size={18} aria-hidden />All charts</button>}
                contentClassName="w-80 p-2 grid grid-cols-4 gap-2"
            >
                {({ close }) => CHART_CHOICES.map(type => tile(type, close))}
            </Popover>
        </div>
    );
};
