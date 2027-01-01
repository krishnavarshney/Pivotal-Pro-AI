import { v4 as newId } from 'uuid';
import React, { useState, useEffect, useRef } from 'react';
import _ from 'lodash';
import { Settings, Paintbrush, Sliders, Columns, List, Hash, Filter, Check, Copy, Type } from 'lucide-react';
import { useDashboard } from '../../../contexts/DashboardProvider';
import { DateGrain, WidgetState, TableSettings, FieldDragItem, Pill, FieldType, AggregationType, ChartType, ContextMenuItem, SectionSettings, ChartSettings, Calculation } from '../../../utils/types';
import { inputClasses, labelClasses } from '../../ui/utils';
import { ChartTypeSelector } from '../../ui/ChartTypeSelector';
import { ToggleSwitch } from '../../ui/ToggleSwitch';
import { Shelf } from '../../ui/Shelf';
import { HelpIcon } from '../../ui/HelpIcon';
import { ColorPicker } from '../../ui/ColorPicker';
import { COLOR_PALETTES, paletteLabel } from '../../../utils/constants';
import { AGGREGATIONS, isCounting } from '../../../utils/dataProcessing/aggregation';
import { CALCULATIONS, canCalculate, canRun } from '../../../utils/dataProcessing/calculations';
import { ColourRules } from './ColourRules';
import { canHaveGoal, GoalSettings } from './GoalSettings';
import { EditorTabButton } from './EditorTabButton';
import { motion, AnimatePresence } from 'motion/react';
import { needsNumbers, switchChartType } from '../../../utils/chartShelves';
import { generateTitle } from '../../../utils/dataProcessing/widgetProcessor';
import { SegmentedControl } from '../../arc/SegmentedControl';
import { Slider } from '../../arc/Slider';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../ui/Select';
import { Label } from '../../ui/Label';

// FIX: Add aliasing for motion component to fix TypeScript errors.
const MotionDiv = motion.div as any;

const VALUE_SHELVES: (keyof WidgetState['shelves'])[] = ['values', 'values2', 'bubbleSize'];
/** A name cannot be added up, but it can be counted: how many customers bought something. */
const asValue = (pill: Pill): Pill => (pill.type === FieldType.MEASURE ? pill : { ...pill, aggregation: AggregationType.COUNT_UNIQUE });

const DATE_GRAINS: DateGrain[] = ['year', 'quarter', 'month', 'week', 'day', 'hour'];

const SectionSettingsPanel: React.FC = () => {
    const { editingWidgetState, updateEditingWidget } = useDashboard();
    const widget = editingWidgetState;

    if (!widget || widget.displayMode !== 'section') return null;

    const settings = widget.sectionSettings || {};

    const handleSettingsChange = (update: Partial<SectionSettings>) => {
        updateEditingWidget(w => ({
            ...w,
            sectionSettings: {
                ...(w.sectionSettings || {}),
                ...update,
            },
        }));
    };
    
    const fontFamilies = ['var(--font-sans)', 'var(--font-display)', 'var(--font-mono)', 'Inter, sans-serif', 'Manrope, sans-serif', 'Roboto Mono, monospace', 'Playfair Display, serif'];

    return (
        <div className="space-y-6">
            <div>
                <h4 className="text-base font-semibold text-foreground mb-3">Text formatting</h4>
                <div className="space-y-4">
                    <div>
                        <label className={labelClasses}>Font family</label>
                        <select value={settings.fontFamily || 'var(--font-display)'} onChange={e => handleSettingsChange({ fontFamily: e.target.value })} className={`${inputClasses} mt-1`}>
                            {fontFamilies.map(f => <option key={f} value={f}>{f.replace(/var\(--font-|\)/g, '').split(',')[0]}</option>)}
                        </select>
                    </div>
                    <div>
                        <label className={labelClasses}>Font size ({settings.fontSize || 18}px)</label>
                        <Slider label="Font size" min={12} max={48} step={1} value={settings.fontSize || 18} onChange={v => handleSettingsChange({ fontSize: v })} />
                    </div>
                    <div>
                        <label className={labelClasses}>Font weight</label>
                        <SegmentedControl isWide className="mt-1" label="Font weight" value={settings.fontWeight ?? 'normal'} onChange={fontWeight => handleSettingsChange({ fontWeight })} options={[{ value: 'normal', label: 'Normal' }, { value: 'bold', label: 'Bold' }]} />
                    </div>
                    <div>
                        <label className={labelClasses}>Text align</label>
                        <SegmentedControl isWide className="mt-1" label="Text align" value={settings.textAlign ?? 'left'} onChange={textAlign => handleSettingsChange({ textAlign })} options={[{ value: 'left', label: 'Left' }, { value: 'center', label: 'Center' }, { value: 'right', label: 'Right' }]} />
                    </div>
                    <div>
                        <label className={labelClasses}>Text color</label>
                        <ColorPicker color={settings.color} onChange={c => handleSettingsChange({ color: c })} />
                    </div>
                </div>
            </div>

            <div>
                <h4 className="text-base font-semibold text-foreground mb-3 pt-6 border-t border-border">Container formatting</h4>
                <div className="space-y-4">
                    <div>
                        <label className={labelClasses}>Background color</label>
                        <ColorPicker color={settings.backgroundColor} onChange={c => handleSettingsChange({ backgroundColor: c })} />
                    </div>
                    <div>
                        <label className={labelClasses}>Border radius ({settings.borderRadius ?? 12}px)</label>
                        <Slider label="Border radius" min={0} max={32} step={1} value={settings.borderRadius ?? 12} onChange={v => handleSettingsChange({ borderRadius: v })} />
                    </div>
                    <div>
                        <label className={labelClasses}>Vertical padding ({settings.paddingY ?? 8}px)</label>
                        <Slider label="Vertical padding" min={0} max={32} step={1} value={settings.paddingY ?? 8} onChange={v => handleSettingsChange({ paddingY: v })} />
                    </div>
                    <div>
                        <label className={labelClasses}>Shadow</label>
                        <select value={settings.shadow || 'none'} onChange={e => handleSettingsChange({ shadow: e.target.value as any })} className={`${inputClasses} mt-1`}>
                            <option value="none">None</option>
                            <option value="sm">Small</option>
                            <option value="md">Medium</option>
                            <option value="lg">Large</option>
                            <option value="xl">Extra large</option>
                        </select>
                    </div>
                </div>
            </div>
        </div>
    );
};

export const ConfigurationPanel: React.FC = () => {
    const { 
        editingWidgetState,
        updateEditingWidget,
        openFilterConfigModal,
        openValueFormatModal,
        openContextMenu,
        blendedFields,
        getWidgetDataset
    } = useDashboard();
    
    const [activeTab, setActiveTab] = useState<'configuration' | 'formatting' | 'settings'>('configuration');
    
    const localWidget = editingWidgetState;
    
    const handleUpdate = (update: Partial<WidgetState> | ((prevState: WidgetState) => WidgetState)) => {
        updateEditingWidget(update);
    };

     const handleSubtotalsToggle = (enabled: boolean) => {
        handleUpdate(w => ({
            ...w,
            subtotalSettings: { ...w.subtotalSettings, rows: enabled, columns: enabled },
        }));
    };

    const handleChartSettingsUpdate = (update: Partial<ChartSettings>) => {
        handleUpdate(w => ({ ...w, chartSettings: { ...w.chartSettings, ...update } }));
    };

    // The title follows the fields until the user writes their own
    const suggestedTitle = localWidget ? generateTitle(localWidget) : '';
    const lastSuggestion = useRef(suggestedTitle);
    useEffect(() => {
        const previous = lastSuggestion.current;
        lastSuggestion.current = suggestedTitle;
        if (!localWidget || localWidget.displayMode === 'section' || localWidget.displayMode === 'control' || previous === suggestedTitle) return;
        if (!localWidget.title || localWidget.title === previous) handleUpdate({ title: suggestedTitle });
    }, [suggestedTitle]);

    if (!localWidget) return null;

    if (localWidget.displayMode === 'section') {
        return (
            <div className="h-full flex flex-col p-4 gap-4">
                <div className="flex-shrink-0">
                    <label className="text-sm font-medium text-muted-foreground mb-1">Section title</label>
                    <input type="text" value={localWidget.title} onChange={e => handleUpdate({ title: e.target.value })} className={`${inputClasses} text-base font-semibold`} />
                </div>
                 <div className="flex-grow overflow-y-auto -mr-4 pr-4">
                    <SectionSettingsPanel />
                </div>
            </div>
        );
    }

     if (localWidget.displayMode === 'control') {
        const allFields = [...blendedFields.dimensions, ...blendedFields.measures];
        const targetField = allFields.find(f => f.name === localWidget.targetId);

        const handleFieldChange = (fieldName: string) => {
            const field = allFields.find(f => f.name === fieldName);
            if (field) {
                let display: NonNullable<WidgetState['controlSettings']>['display'];
                if (field.type === FieldType.MEASURE) display = 'range';
                else if (field.type === FieldType.DATETIME) display = 'datepicker';
                else display = 'list';
                
                handleUpdate({
                    targetType: 'field',
                    targetId: field.name,
                    title: `Filter by ${field.simpleName}`,
                    controlSettings: { display }
                });
            }
        };
        
        // Not a hook: this branch is skipped for other widgets, and the number of hooks must not change
        const displayOptions = !targetField ? []
            : targetField.type === FieldType.MEASURE ? ['range']
            : targetField.type === FieldType.DATETIME ? ['datepicker']
            : ['list', 'dropdown', 'tabs'];
        
        return (
            <div className="p-4 space-y-4">
                <div>
                    <Label>Field to filter</Label>
                    <Select value={targetField?.name ?? ''} onValueChange={handleFieldChange}>
                        <SelectTrigger>
                            <SelectValue placeholder="Select a field..." />
                        </SelectTrigger>
                        <SelectContent>
                            {allFields.map(f => (
                                <SelectItem key={f.name} value={f.name}>{f.simpleName}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                {targetField && (
                    <div>
                        <Label>Display as</Label>
                        <Select
                            value={localWidget.controlSettings?.display || ''}
                            onValueChange={(val) => handleUpdate(w => ({...w, controlSettings: { display: val as any }}))}
                        >
                            <SelectTrigger>
                                <SelectValue placeholder="Select display type..." />
                            </SelectTrigger>
                            <SelectContent>
                                {displayOptions.map(opt => (
                                    <SelectItem key={opt} value={opt}>{_.capitalize(opt)}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                )}
            </div>
        );
    }


    const handleTableSettingsUpdate = (update: Partial<TableSettings>) => {
        handleUpdate(w => ({ ...w, tableSettings: { ...w.tableSettings, ...update } }));
    };

    const handlePillUpdate = (shelfId: keyof WidgetState['shelves'], index: number, update: Partial<Pill>) => {
         handleUpdate(prev => {
             if(!prev) return prev;
             const newShelves = _.cloneDeep(prev.shelves);
             if (newShelves[shelfId]?.[index]) {
                newShelves[shelfId]![index] = { ...newShelves[shelfId]![index], ...update };
                return { ...prev, shelves: newShelves };
             }
             return prev;
        });
    };
    
    const handleDrop = (shelfId: keyof WidgetState['shelves'], item: FieldDragItem) => {
        const newPill: Pill = {
            id: newId(), name: item.name, simpleName: item.simpleName, type: item.type,
            aggregation: item.type === FieldType.MEASURE ? AggregationType.SUM : AggregationType.COUNT,
            isCalculated: item.isCalculated, formula: item.formula,
        };
        const currentPills = localWidget.shelves[shelfId] || [];
        const isValue = VALUE_SHELVES.includes(shelfId);
        if (item.type !== FieldType.MEASURE && !isValue && shelfId !== 'filters' && shelfId !== 'category') {
             const columns = localWidget.shelves.columns || [];
             const rows = localWidget.shelves.rows || [];
             if ([...columns, ...rows].some(p => p.name === item.name)) return;
        }
        const newPills = [...currentPills, isValue ? asValue(newPill) : newPill];
        handleUpdate({ shelves: { ...localWidget.shelves, [shelfId]: newPills } });
    };

    const handleRemovePill = (shelfId: keyof WidgetState['shelves'], index: number) => {
        handleUpdate(prev => {
            const newShelf = [...(prev.shelves[shelfId] || [])];
            newShelf.splice(index, 1);
            return { ...prev, shelves: { ...prev.shelves, [shelfId]: newShelf } };
        });
    };

    const handleMovePill = (dragIndex: number, hoverIndex: number, sourceShelf: keyof WidgetState['shelves'], targetShelf: keyof WidgetState['shelves']) => {
        handleUpdate(w => {
            const sourcePills = [...(w.shelves[sourceShelf] || [])];
            const draggedPill = sourcePills[dragIndex];
            if (!draggedPill) return w;
            
            sourcePills.splice(dragIndex, 1);
            if (sourceShelf === targetShelf) {
                sourcePills.splice(hoverIndex, 0, draggedPill);
                return { ...w, shelves: { ...w.shelves, [sourceShelf]: sourcePills } };
            } else {
                const targetPills = [...(w.shelves[targetShelf] || [])];
                targetPills.splice(hoverIndex, 0, VALUE_SHELVES.includes(targetShelf) ? asValue(draggedPill) : draggedPill);
                return { ...w, shelves: { ...w.shelves, [sourceShelf]: sourcePills, [targetShelf]: targetPills } };
            }
        });
    };
    
    const handlePillClick = (e: React.MouseEvent, shelfId: keyof WidgetState['shelves'], pill: Pill, index: number) => {
        if (shelfId === 'filters') {
            openFilterConfigModal(pill, (updatedPill) => handlePillUpdate('filters', index, updatedPill));
        } else if ((shelfId === 'rows' || shelfId === 'columns') && !isBubbleOrScatter) {
            // What dragging does, for touch screens and for those who do not know they can drag
            const other = shelfId === 'rows' ? 'columns' : 'rows';
            const moveTo = (shelf: 'rows' | 'columns' | 'values') => () => handleMovePill(index, localWidget.shelves[shelf]?.length ?? 0, shelfId, shelf);
            openContextMenu(e.clientX, e.clientY, [
                { label: `Move to ${other}`, icon: shelfIcons[other], onClick: moveTo(other) },
                { label: 'Count unique values', icon: <Hash size={16} />, disabled: needsNumbers(localWidget.chartType), onClick: moveTo('values') },
            ]);
        }
    };
    
    const handlePillContextMenu = (e: React.MouseEvent, shelfId: 'values' | 'values2' | 'bubbleSize', pill: Pill, index: number) => {
        e.preventDefault();
        const tick = (isChosen: boolean) => (isChosen ? <Check size={16} /> : <div className="w-4" />);
        const items: ContextMenuItem[] = [
            ...Object.values(AggregationType).filter(agg => pill.type === FieldType.MEASURE || isCounting(agg)).map(agg => ({
                label: AGGREGATIONS[agg].menu,
                icon: tick(pill.aggregation === agg),
                // A running total of averages means nothing
                onClick: () => handlePillUpdate(shelfId, index, { aggregation: agg, ...(pill.calculation === 'runningTotal' && !canRun(agg) && { calculation: undefined }) }),
            })),
            ...(shelfId !== 'bubbleSize' && canCalculate(localWidget) ? [
                { label: '---', onClick: () => {} },
                ...(Object.entries(CALCULATIONS) as [Calculation, (typeof CALCULATIONS)[Calculation]][]).map(([calculation, { menu }]) => ({
                    label: menu,
                    icon: tick(pill.calculation === calculation),
                    disabled: calculation === 'runningTotal' && !canRun(pill.aggregation),
                    onClick: () => handlePillUpdate(shelfId, index, { calculation: pill.calculation === calculation ? undefined : calculation }),
                })),
                { label: '---', onClick: () => {} },
                {
                    label: 'Duplicate', icon: <Copy size={16} />,
                    onClick: () => handleUpdate(w => {
                        const shelf = [...(w.shelves[shelfId] || [])];
                        shelf.splice(index + 1, 0, { ...pill, id: newId() });
                        return { ...w, shelves: { ...w.shelves, [shelfId]: shelf } };
                    }),
                },
            ] : [{ label: '---', onClick: () => {} }]),
            { label: 'Format...', icon: <Type size={16} />, onClick: () => {
                openValueFormatModal(pill, (newFormatting) => {
                    handlePillUpdate(shelfId, index, { formatting: newFormatting });
                });
            }}
        ];
        openContextMenu(e.clientX, e.clientY, items);
    };

    const isBubbleChart = localWidget.chartType === ChartType.BUBBLE;
    const isScatterChart = localWidget.chartType === ChartType.SCATTER;
    const isBubbleOrScatter = isBubbleChart || isScatterChart;
    const isDualAxis = localWidget.chartType === ChartType.DUAL_AXIS;

    const handleKpiSettings = (update: WidgetState['kpiSettings']) => handleUpdate(w => ({ ...w, kpiSettings: { ...w.kpiSettings, ...update } }));
    const dateFields = (getWidgetDataset(localWidget).dataset?.fields ?? blendedFields).dimensions.filter(f => f.type === FieldType.DATETIME);

    const shelfIcons: Record<string, React.ReactNode> = {
        category: <List size={16} />,
        columns: <Columns size={16} />,
        rows: <List size={16} />,
        values: <Hash size={16} />,
        values2: <Hash size={16} />,
        filters: <Filter size={16} />,
    };

    const shelvesConfig = [
        { id: 'category', title: 'Colour by', helpText: 'Use a category to colour bubbles or scatter points.', condition: () => isBubbleOrScatter, canDrop: (item: any) => (item.pill?.type || item.type) === FieldType.DIMENSION },
        { id: 'columns', title: isBubbleOrScatter ? 'X axis (number)' : 'Columns', helpText: 'Each value becomes a column in a table, or a colour in a chart.', condition: () => true, canDrop: (item: any) => ((item.pill?.type || item.type) === FieldType.MEASURE) === isBubbleOrScatter },
        { id: 'rows', title: isBubbleOrScatter ? 'Y axis (number)' : 'Rows', helpText: 'Each value becomes a row in a table, or a place on the axis of a chart.', condition: () => true, canDrop: (item: any) => ((item.pill?.type || item.type) === FieldType.MEASURE) === isBubbleOrScatter },
        { id: 'values', title: isBubbleChart ? 'Bubble size (number)' : 'Values', helpText: 'What is measured, such as the height of a bar. Click a field to choose the total, the average or another way. A category is counted.', condition: () => !isScatterChart, canDrop: (item: any) => (item.pill?.type || item.type) === FieldType.MEASURE || !needsNumbers(localWidget.chartType) },
        { id: 'values2', title: 'Second axis (numbers)', helpText: 'These get an axis of their own on the right, for numbers of a different size.', condition: () => isDualAxis, canDrop: (item: any) => (item.pill?.type || item.type) === FieldType.MEASURE || !needsNumbers(localWidget.chartType) },
        { id: 'filters', title: 'Filters', helpText: 'Apply filters to this widget only. To filter the whole page, use Page filters on the page itself.', condition: () => true, canDrop: () => true },
    ].filter(shelf => !shelf.condition || shelf.condition());

    return (
        <div className="h-full flex flex-col p-4 gap-4">
            <div className="flex-shrink-0 space-y-4">
                <div>
                    <label className="text-sm font-medium text-muted-foreground mb-1">Widget title</label>
                    <input type="text" placeholder="Widget title" value={localWidget.title} onChange={e => handleUpdate({ title: e.target.value })} className={`${inputClasses} text-base font-semibold`} />
                </div>
                <div className="flex items-end gap-4">
                    <div className="flex-grow">
                        <label className="block text-sm font-medium text-muted-foreground mb-1">Chart type</label>
                        <ChartTypeSelector chartType={localWidget.chartType} onChartTypeChange={type => handleUpdate(w => switchChartType(w, type))} />
                    </div>
                     <ToggleSwitch 
                        label="Show subtotals"
                        enabled={!!localWidget.subtotalSettings.rows || !!localWidget.subtotalSettings.columns} 
                        onChange={handleSubtotalsToggle}
                    />
                </div>
            </div>

            <div className="flex-shrink-0 border-b border-border flex">
                <EditorTabButton tabId="configuration" activeTab={activeTab} setActiveTab={setActiveTab} icon={<Settings size={16}/>}>Configuration</EditorTabButton>
                <EditorTabButton tabId="formatting" activeTab={activeTab} setActiveTab={setActiveTab} icon={<Paintbrush size={16}/>}>Formatting</EditorTabButton>
                <EditorTabButton tabId="settings" activeTab={activeTab} setActiveTab={setActiveTab} icon={<Sliders size={16}/>}>Settings</EditorTabButton>
            </div>

            <div className="flex-grow overflow-y-auto -mr-4 pr-4">
                <AnimatePresence mode="wait">
                    <MotionDiv key={activeTab} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }} transition={{ duration: 0.2 }}>
                        {activeTab === 'configuration' && (
                            <div className="space-y-4">
                                {shelvesConfig.map(shelf => (
                                    <div key={shelf.id}>
                                        <Shelf
                                        shelfId={shelf.id as any} title={shelf.title}
                                        helpText={shelf.helpText}
                                        icon={shelfIcons[shelf.id]}
                                        pills={localWidget.shelves[shelf.id as keyof typeof localWidget.shelves] || []}
                                        onDrop={(item) => handleDrop(shelf.id as keyof WidgetState['shelves'], item)}
                                        onRemovePill={(index) => handleRemovePill(shelf.id as keyof WidgetState['shelves'], index)}
                                        onUpdatePill={(index, update) => handlePillUpdate(shelf.id as keyof WidgetState['shelves'], index, update)}
                                        onMovePill={(dragIndex, hoverIndex, sourceShelf) => handleMovePill(dragIndex, hoverIndex, sourceShelf as keyof WidgetState['shelves'], shelf.id as keyof WidgetState['shelves'])}
                                        onPillClick={(pill, index, e) => ['values', 'values2', 'bubbleSize'].includes(shelf.id) ? handlePillContextMenu(e, shelf.id as 'values', pill, index) : handlePillClick(e, shelf.id as keyof WidgetState['shelves'], pill, index)}
                                        onPillContextMenu={(e, pill, index) => {
                                            if (['values', 'values2', 'bubbleSize'].includes(shelf.id)) {
                                                handlePillContextMenu(e, shelf.id as 'values' | 'values2' | 'bubbleSize', pill, index);
                                            }
                                        }}
                                        canDrop={shelf.canDrop}
                                    />
                                        {(shelf.id === 'rows' || shelf.id === 'columns') && !isBubbleOrScatter && (localWidget.shelves[shelf.id] || []).map((pill, index) => pill.type === FieldType.DATETIME && localWidget.chartType !== ChartType.CALENDAR && (
                                            <label key={pill.id} className="mt-2 flex items-center justify-between gap-3 text-sm text-muted-foreground">
                                                <span className="truncate">Group {pill.simpleName} by</span>
                                                <select
                                                    value={pill.dateGrain === 'exact' ? '' : pill.dateGrain ?? ''}
                                                    onChange={e => handlePillUpdate(shelf.id as 'rows' | 'columns', index, { dateGrain: (e.target.value || undefined) as DateGrain | undefined })}
                                                    className="h-9 w-36 flex-shrink-0 rounded-lg border border-input bg-background px-2 text-sm text-foreground"
                                                >
                                                    <option value="">{localWidget.displayMode === 'table' ? 'Every date' : 'Automatic'}</option>
                                                    {DATE_GRAINS.map(grain => <option key={grain} value={grain}>{_.capitalize(grain)}</option>)}
                                                </select>
                                            </label>
                                        ))}
                                    </div>
                                ))}
                            </div>
                        )}
                        {activeTab === 'formatting' && (
                            <div className="space-y-4">
                                <div>
                                    <label className="text-sm font-medium text-muted-foreground">Color palette</label>
                                    <select value={localWidget.colorPalette} onChange={e => handleUpdate({ colorPalette: e.target.value })} className={`${inputClasses} mt-1`}>
                                        {Object.keys(COLOR_PALETTES).map(name => <option key={name} value={name}>{paletteLabel(name)}</option>)}
                                    </select>
                                </div>
                                {localWidget.displayMode === 'chart' && (
                                    <>
                                        <div className="pt-4 border-t border-border/50">
                                            <h4 className="font-semibold text-foreground">Chart options</h4>
                                        </div>
                                        <ToggleSwitch 
                                            label="Show legend" 
                                            enabled={localWidget.chartSettings?.showLegend !== false} 
                                            onChange={val => handleChartSettingsUpdate({ showLegend: val })} 
                                        />
                                        {localWidget.chartSettings?.showLegend !== false && (
                                            <div>
                                                <label className={labelClasses}>Legend position</label>
                                                <select 
                                                    value={localWidget.chartSettings?.legendPosition || 'bottom'} 
                                                    onChange={e => handleChartSettingsUpdate({ legendPosition: e.target.value as any })} 
                                                    className={`${inputClasses} mt-1`}
                                                >
                                                    <option value="top">Top</option>
                                                    <option value="bottom">Bottom</option>
                                                    <option value="left">Left</option>
                                                    <option value="right">Right</option>
                                                </select>
                                            </div>
                                        )}
                                    </>
                                )}
                                {localWidget.displayMode === 'table' && (
                                    <>
                                        <h4 className="text-base font-semibold text-foreground pt-4 border-t border-border">Table formatting</h4>
                                        <div className="space-y-4">
                                            <div>
                                                <label className={labelClasses}>Table theme</label>
                                                <select value={localWidget.tableSettings?.theme || 'default'} onChange={e => handleTableSettingsUpdate({ theme: e.target.value as any })} className={`${inputClasses} mt-1`}>
                                                    <option value="default">Default</option>
                                                    <option value="minimal">Minimal</option>
                                                    <option value="modern">Modern</option>
                                                    <option value="bold-header">Bold header</option>
                                                </select>
                                            </div>
                                            <ToggleSwitch label="Striped rows" enabled={localWidget.tableSettings?.striped !== false} onChange={val => handleTableSettingsUpdate({ striped: val })} />
                                            <ToggleSwitch label="Show grid lines" enabled={localWidget.tableSettings?.showGrid !== false} onChange={val => handleTableSettingsUpdate({ showGrid: val })} />
                                            <ToggleSwitch 
                                                label={
                                                    <div className="flex items-center gap-2">
                                                        Group columns by number
                                                        <HelpIcon helpText="On: each number gets its own block of columns. Off: each category does." />
                                                    </div>
                                                }
                                                enabled={localWidget.tableSettings?.pivotMeasureLayout === 'vertical'} 
                                                onChange={val => handleTableSettingsUpdate({ pivotMeasureLayout: val ? 'vertical' : 'horizontal' })} 
                                            />
                                        </div>
                                        <h4 className="text-base font-semibold text-foreground pt-4 border-t border-border">Advanced formatting</h4>
                                         <div className="space-y-4">
                                            <div><label className={labelClasses}>Header background</label><ColorPicker color={localWidget.tableSettings?.headerBackgroundColor} onChange={c => handleTableSettingsUpdate({ headerBackgroundColor: c })} /></div>
                                            <div><label className={labelClasses}>Header font color</label><ColorPicker color={localWidget.tableSettings?.headerFontColor} onChange={c => handleTableSettingsUpdate({ headerFontColor: c })} /></div>
                                            <div><label className={labelClasses}>Header border color</label><ColorPicker color={localWidget.tableSettings?.headerBorderColor} onChange={c => handleTableSettingsUpdate({ headerBorderColor: c })} /></div>
                                            <div><label className={labelClasses}>Grid color</label><ColorPicker color={localWidget.tableSettings?.gridColor} onChange={c => handleTableSettingsUpdate({ gridColor: c })} /></div>
                                            <div>
                                                <label className={labelClasses}>Header font size ({localWidget.tableSettings?.headerFontSize || 12}px)</label>
                                                <Slider label="Header font size" min={10} max={20} step={1} value={localWidget.tableSettings?.headerFontSize || 12} onChange={v => handleTableSettingsUpdate({ headerFontSize: v })} />
                                            </div>
                                            <div>
                                                <label className={labelClasses}>Grid style</label>
                                                 <select value={localWidget.tableSettings?.gridStyle || 'solid'} onChange={e => handleTableSettingsUpdate({ gridStyle: e.target.value as any })} className={`${inputClasses} mt-1`}>
                                                    <option value="solid">Solid</option>
                                                    <option value="dashed">Dashed</option>
                                                    <option value="dotted">Dotted</option>
                                                </select>
                                            </div>
                                         </div>
                                        <ColourRules widget={localWidget} onChange={colourRules => handleUpdate({ colourRules })} />
                                    </>
                                )}
                            </div>
                        )}
                        {activeTab === 'settings' && (
                            <div className="space-y-4">
                                <ToggleSwitch label="Clicking this chart filters the page" enabled={!!localWidget.isCrossFilterSource} onChange={val => handleUpdate({ isCrossFilterSource: val })} />
                                
                                {localWidget.chartType === ChartType.KPI && localWidget.displayMode === 'chart' && (
                                    <>
                                        <label className={`${labelClasses} block`}>
                                            Compare over
                                            <select value={localWidget.kpiSettings?.dateField ?? ''} onChange={e => handleKpiSettings({ dateField: e.target.value || undefined })} className={`${inputClasses} mt-1`}>
                                                <option value="">Automatic</option>
                                                <option value="none">None</option>
                                                {dateFields.map(f => <option key={f.name} value={f.name}>{f.simpleName}</option>)}
                                            </select>
                                        </label>
                                        <label className={`${labelClasses} block`}>
                                            A rise is
                                            <select value={localWidget.kpiSettings?.riseIs ?? ''} onChange={e => handleKpiSettings({ riseIs: (e.target.value || undefined) as NonNullable<WidgetState['kpiSettings']>['riseIs'] })} className={`${inputClasses} mt-1`}>
                                                <option value="">Automatic</option>
                                                <option value="good">Good</option>
                                                <option value="bad">Bad</option>
                                                <option value="neutral">Neutral</option>
                                            </select>
                                        </label>
                                    </>
                                )}

                                {canHaveGoal(localWidget) && <GoalSettings widget={localWidget} onChange={goal => handleUpdate({ goal })} />}

                                { [ChartType.BAR, ChartType.LINE, ChartType.AREA].includes(localWidget.chartType) && (
                                    <>
                                        <h4 className="text-base font-semibold text-foreground pt-4 border-t border-border">Chart settings</h4>
                                        <ToggleSwitch 
                                            label={
                                                <div className="flex items-center gap-2">
                                                    Stack series
                                                    <HelpIcon helpText="When enabled, series are stacked on top of each other. Useful for part-to-whole analysis." />
                                                </div>
                                            }
                                            enabled={localWidget.isStacked ?? localWidget.chartType === ChartType.AREA}
                                            onChange={val => handleUpdate({ isStacked: val })}
                                        />
                                    </>
                                )}
                            </div>
                        )}
                    </MotionDiv>
                </AnimatePresence>
            </div>
        </div>
    );
};