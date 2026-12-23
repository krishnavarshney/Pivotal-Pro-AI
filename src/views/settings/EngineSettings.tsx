import React from 'react';
import { Section } from '../../components/common/Section';
import { useDashboard } from '../../contexts/DashboardProvider';
import { ChartLibrary } from '../../utils/types';
import _ from 'lodash';

export const EngineSettings: React.FC = () => {
    const { chartLibrary, setChartLibrary } = useDashboard();
    
    return (
        <Section title="Chart engine" description="Select the rendering library for visualizations. Some chart types, such as treemaps and gauges, are always drawn by ECharts.">
            <div className="flex flex-col md:flex-row gap-4">
                {(['recharts', 'apexcharts', 'echarts'] as ChartLibrary[]).map(lib => (
                        <button
                        key={lib}
                        aria-pressed={chartLibrary === lib}
                        onClick={() => setChartLibrary(lib)}
                        className={`flex-1 p-4 rounded-lg border-2 transition-colors ${chartLibrary === lib ? 'border-primary bg-primary/10' : 'border-border hover:border-border/80'}`}
                    >
                        <span className="font-semibold text-foreground">{_.capitalize(lib === 'recharts' ? 'Shadcn/Recharts' : lib)}</span>
                    </button>
                ))}
            </div>
        </Section>
    );
};