import React from 'react';
import { Section } from '../../components/common/Section';
import { useDashboard } from '../../contexts/DashboardProvider';
import { CHART_CHOICES } from '../../utils/chartShelves';
import { COLOR_PALETTES, paletteLabel } from '../../utils/constants';
import { SelectField } from '../../components/ui/SelectField';

export const DefaultsSettings: React.FC = () => {
    const { dashboardDefaults, setDashboardDefaults } = useDashboard();
    
    return (
        <Section title="Defaults" description="What new widgets start with.">
            <div className="space-y-4">
                <div>
                    <label className="text-sm font-medium text-muted-foreground">Default color palette</label>
                    <SelectField aria-label="Default color palette" value={dashboardDefaults.colorPalette} onChange={colorPalette => setDashboardDefaults(d => ({ ...d, colorPalette }))} options={Object.keys(COLOR_PALETTES).map(name => [name, paletteLabel(name)])} className="mt-1" />
                </div>
                    <div>
                    <label className="text-sm font-medium text-muted-foreground">Default chart type</label>
                    <SelectField aria-label="Default chart type" value={dashboardDefaults.chartType} onChange={chartType => setDashboardDefaults(d => ({ ...d, chartType }))} options={CHART_CHOICES.map(type => [type, type])} className="mt-1" />
                </div>
            </div>
        </Section>
    );
};