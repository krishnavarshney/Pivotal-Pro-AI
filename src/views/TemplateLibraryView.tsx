import React, { useState } from 'react';
import * as _ from 'lodash-es';
import { Plus } from 'lucide-react';
import { useDashboard } from '../contexts/DashboardProvider';
import { Template } from '../utils/types';
import { ViewHeader } from '../components/common/ViewHeader';
import { EmptyState } from '../components/arc/EmptyState';
import { SearchField } from '../components/arc/SearchField';
import { ChartIcon } from '../components/ui/chartIcons';
import { cn } from '../components/ui/utils';
import { Button } from '../components/ui/Button';
import { DASHBOARD_TEMPLATES } from '../utils/constants';
import { countFit } from '../utils/templates';
import { Card } from '../components/ui/Card';

/** The real layout of the page, drawn small, with the kind of chart in each place. */
const LayoutPreview: React.FC<{ template: Template }> = ({ template }) => {
    const items = template.page.layouts?.lg || [];
    const rows = Math.max(1, ...items.map(item => item.y + item.h));
    if (items.length === 0) return <div aria-hidden className="flex h-full items-center justify-center rounded-lg border-2 border-dashed border-border text-muted-foreground"><Plus size={24} /></div>;
    return (
        <div className="relative w-full h-full" aria-hidden="true">
            {items.map(item => {
                const type = template.page.widgets?.find(widget => widget.id === item.i)?.chartType;
                return (
                    <div key={item.i} className="absolute p-[3px]" style={{ left: `${(item.x / 24) * 100}%`, width: `${(item.w / 24) * 100}%`, top: `${(item.y / rows) * 100}%`, height: `${(item.h / rows) * 100}%` }}>
                        <div className="flex h-full w-full items-center justify-center rounded border border-border bg-card text-primary">{type && item.h > 3 && <ChartIcon type={type} size={item.h > 4 ? 18 : 14} />}</div>
                    </div>
                );
            })}
        </div>
    );
};

const TemplateCard: React.FC<{ template: Template; fit?: { fits: number; total: number }; onSelect: () => void; onPreview: () => void; }> = ({ template, fit, onSelect, onPreview }) => (
    <Card className="flex flex-col overflow-hidden">
        <div className="h-44 border-b border-border bg-secondary/50 p-4"><LayoutPreview template={template} /></div>
        <div className="flex-grow p-5 pb-4">
            <h3 className="break-words font-display text-lg font-bold text-foreground">{template.name}</h3>
            <p className="mt-1 break-words text-sm text-muted-foreground">{template.description}</p>
            {fit && <p className={cn('mt-3 text-sm', fit.fits > 0 ? 'font-medium text-foreground' : 'text-muted-foreground')}>Fits your data: {fit.fits} of {fit.total} {fit.total === 1 ? 'chart' : 'charts'}</p>}
        </div>
        <div className="flex items-center gap-2 px-5 pb-5">
            <Button variant="outline" size="sm" onClick={onSelect}>Use this</Button>
            <Button variant="ghost" size="sm" onClick={onPreview}>Preview</Button>
        </div>
    </Card>
);

export const TemplateLibraryView: React.FC = () => {
    const { addNewPage, openFieldMappingModal, userTemplates, openTemplatePreviewModal, setView, blendedFields } = useDashboard();
    const [searchTerm, setSearchTerm] = useState('');

    const allTemplates = [...DASHBOARD_TEMPLATES, ...userTemplates];
    const fields = [...blendedFields.dimensions, ...blendedFields.measures];
    const search = searchTerm.toLowerCase();
    const cards = _.sortBy(
        allTemplates
            .filter(t => t.name.toLowerCase().includes(search) || t.description.toLowerCase().includes(search))
            .map(template => {
                // A template without charts has nothing to fit
                const fit = fields.length ? countFit(template, fields) : undefined;
                return { template, fit: fit?.total ? fit : undefined };
            }),
        [c => c.template.id !== 'blank', c => (c.fit ? -c.fit.fits / c.fit.total : 0), c => c.template.name.toLowerCase()],
    );

    const handleSelect = (template: Template) => {
        if (template.requiredFields && template.requiredFields.length > 0) {
            openFieldMappingModal(template, () => setView('templates'));
        } else {
            addNewPage(template.page);
        }
    };

    return (
        <div className="h-full flex flex-col bg-background">
            <ViewHeader title="New page">
                {allTemplates.length >= 8 && (
                    <SearchField className="w-full max-w-xs" placeholder="Search templates" value={searchTerm} onChange={setSearchTerm} />
                )}
            </ViewHeader>
            <div className="flex-grow min-h-0 overflow-y-auto p-4 sm:p-6">
                {cards.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
                        {cards.map(({ template, fit }) => (
                            <TemplateCard key={template.id} template={template} fit={fit} onSelect={() => handleSelect(template)} onPreview={() => openTemplatePreviewModal(template)} />
                        ))}
                    </div>
                ) : (
                    <EmptyState title={`No templates match "${searchTerm}"`} action={<Button variant="outline" onClick={() => setSearchTerm('')}>Clear the search</Button>} />
                )}
            </div>
        </div>
    );
};
