import React, { useState } from 'react';
import _ from 'lodash';
import { Search as MagnifyingGlass, List as ListBullets } from 'lucide-react';
import { useDashboard } from '../contexts/DashboardProvider';
import { Template } from '../utils/types';
import { ViewHeader } from '../components/common/ViewHeader';
import { inputClasses, cn } from '../components/ui/utils';
import { Button } from '../components/ui/Button';
import { DASHBOARD_TEMPLATES } from '../utils/constants';
import { countFit } from '../utils/templates';

/** The real layout of the page, drawn small. */
const LayoutPreview: React.FC<{ template: Template }> = ({ template }) => {
    const items = template.page.layouts?.lg || [];
    const rows = Math.max(1, ...items.map(item => item.y + item.h));
    return (
        <div className="relative w-full h-full" aria-hidden="true">
            {items.map(item => (
                <div key={item.i} className="absolute p-0.5" style={{ left: `${(item.x / 24) * 100}%`, width: `${(item.w / 24) * 100}%`, top: `${(item.y / rows) * 100}%`, height: `${(item.h / rows) * 100}%` }}>
                    <div className="w-full h-full rounded bg-primary/20" />
                </div>
            ))}
        </div>
    );
};

const TemplateCard: React.FC<{ template: Template; fit?: { fits: number; total: number }; onSelect: () => void; onPreview: () => void; }> = ({ template, fit, onSelect, onPreview }) => (
    <div className="bg-card rounded-xl border border-border flex flex-col overflow-hidden">
        <div className="h-40 bg-secondary/30 p-4 border-b border-border">
            <LayoutPreview template={template} />
        </div>
        <div className="p-4 flex-grow">
            <h3 className="font-bold text-lg text-foreground break-words">{template.name}</h3>
            <p className="text-sm text-muted-foreground mt-1 break-words">{template.description}</p>
            {fit && <p className="text-sm font-medium text-foreground mt-3">Fits your data: {fit.fits} of {fit.total} {fit.total === 1 ? 'chart' : 'charts'}</p>}
        </div>
        <div className="border-t border-border flex items-stretch">
            <Button variant="ghost" className="flex-1 rounded-none h-auto py-3" onClick={onPreview}>
                Preview
            </Button>
            <div className="w-px bg-border"></div>
            <Button className="flex-1 rounded-none h-auto py-3" onClick={onSelect}>
                Use this
            </Button>
        </div>
    </div>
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
            <ViewHeader icon={<ListBullets size={24} />} title="Templates" showBackToDashboard={true}>
                {allTemplates.length >= 8 && (
                    <div className="relative w-full max-w-xs">
                        <MagnifyingGlass size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"/>
                        <input type="search" aria-label="Search templates" placeholder="Search templates" value={searchTerm} onChange={e => setSearchTerm(e.target.value)} className={cn(inputClasses, 'pl-9 h-10')} />
                    </div>
                )}
            </ViewHeader>
            <div className="flex-grow min-h-0 overflow-y-auto p-4 sm:p-6">
                {cards.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
                        {cards.map(({ template, fit }) => (
                            <TemplateCard key={template.id} template={template} fit={fit} onSelect={() => handleSelect(template)} onPreview={() => openTemplatePreviewModal(template)} />
                        ))}
                    </div>
                ) : (
                    <p className="text-center text-muted-foreground py-12">No templates match "{searchTerm}".</p>
                )}
            </div>
        </div>
    );
};
