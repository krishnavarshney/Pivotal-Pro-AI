import React from 'react';
import { Section } from '../../components/common/Section';
import { useDashboard } from '../../contexts/DashboardProvider';
import { ChartType } from '../../utils/types';
import { COLOR_PALETTES, paletteLabel } from '../../utils/constants';
import { inputClasses } from '../../components/ui/utils';

export const DefaultsSettings: React.FC = () => {
    const { dashboardDefaults, setDashboardDefaults } = useDashboard();
    
    return (
        <Section title="Defaults" description="What new widgets start with.">
            <div className="space-y-4">
                <div>
                    <label className="text-sm font-medium text-muted-foreground">Default color palette</label>
                    <select value={dashboardDefaults.colorPalette} onChange={e => setDashboardDefaults(d => ({ ...d, colorPalette: e.target.value }))} className={`${inputClasses} mt-1`}>
                        {Object.keys(COLOR_PALETTES).map(name => <option key={name} value={name}>{paletteLabel(name)}</option>)}
                    </select>
                </div>
                    <div>
                    <label className="text-sm font-medium text-muted-foreground">Default chart type</label>
                    <select value={dashboardDefaults.chartType} onChange={e => setDashboardDefaults(d => ({ ...d, chartType: e.target.value as ChartType }))} className={`${inputClasses} mt-1`}>
                        {(Object.values(ChartType) as ChartType[]).filter(t => t !== ChartType.CONTROL).map(type => <option key={type} value={type}>{type}</option>)}
                    </select>
                </div>
            </div>
        </Section>
    );
};