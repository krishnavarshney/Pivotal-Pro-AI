import { FC } from 'react';
import { Plus, X } from 'lucide-react';
import { v4 as newId } from 'uuid';
import { ColourRule, RuleTone, WidgetState } from '../../../utils/types';
import { keyOf, nameValues } from '../../../utils/dataProcessing/calculations';
import { RULE_KINDS, TONES } from '../../../utils/tableRules';
import { Button } from '../../ui/Button';
import { cn, inputClasses } from '../../ui/utils';
import { NumberInput } from './GoalSettings';

export const ColourRules: FC<{ widget: WidgetState; onChange: (rules: ColourRule[]) => void }> = ({ widget, onChange }) => {
    const rules = widget.colourRules ?? [];
    const { values, values2 = [] } = nameValues(widget).shelves;
    const fields = [...values, ...values2].map(pill => ({ key: keyOf(pill), label: pill.simpleName }));
    const update = (id: string, change: Partial<ColourRule>) => onChange(rules.map(rule => (rule.id === id ? { ...rule, ...change } : rule)));

    return (
        <section className="space-y-3 border-t border-border pt-4">
            <h3 className="text-base font-semibold text-foreground">Colour rules</h3>
            {fields.length === 0 ? <p className="text-sm text-muted-foreground">Add a number to Values first.</p> : <>
                {rules.map((rule, i) => {
                    const hasValue = RULE_KINDS.find(({ kind }) => kind === rule.kind)!.hasValue;
                    return (
                        <div key={rule.id} role="group" aria-label={`Rule ${i + 1}`} className="space-y-2 rounded-lg border border-border p-3">
                            <div className="flex gap-2">
                                <select aria-label="Field" value={rule.field} onChange={event => update(rule.id, { field: event.target.value })} className={inputClasses}>
                                    {!fields.some(({ key }) => key === rule.field) && <option value={rule.field}>No longer in this table</option>}
                                    {fields.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
                                </select>
                                <Button variant="ghost" size="icon" aria-label={`Remove rule ${i + 1}`} className="flex-shrink-0" onClick={() => onChange(rules.filter(({ id }) => id !== rule.id))}><X size={16} /></Button>
                            </div>
                            <div className="flex gap-2">
                                <select aria-label="Condition" value={rule.kind} onChange={event => update(rule.id, { kind: event.target.value as ColourRule['kind'] })} className={inputClasses}>
                                    {RULE_KINDS.map(({ kind, label }) => <option key={kind} value={kind}>{label}</option>)}
                                </select>
                                {hasValue && <NumberInput label="Limit" value={Number.isFinite(rule.value) ? rule.value : undefined} onChange={value => update(rule.id, { value: value ?? NaN })} className={cn(inputClasses, 'w-24 flex-shrink-0')} />}
                                <select aria-label="Colour" value={rule.tone} onChange={event => update(rule.id, { tone: event.target.value as RuleTone })} className={cn(inputClasses, 'w-28 flex-shrink-0')}>
                                    {Object.entries(TONES).map(([tone, { label, mark }]) => <option key={tone} value={tone}>{rule.kind === 'scale' ? label : `${mark} ${label}`}</option>)}
                                </select>
                            </div>
                        </div>
                    );
                })}
                {rules.length > 1 && <p className="text-xs text-muted-foreground">The first rule that fits a cell counts.</p>}
                <Button variant="outline" size="sm" onClick={() => onChange([...rules, { id: newId(), field: fields[0].key, kind: 'below', value: 0, tone: 'red' }])}><Plus size={16} /> Add a rule</Button>
            </>}
        </section>
    );
};
