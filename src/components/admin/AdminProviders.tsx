import { FC, FormEvent, useState } from 'react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { useLoad } from '../../hooks/useLoad';
import * as adminService from '../../services/adminService';
import { listModels } from '../../services/aiProvider';
import { notificationService } from '../../services/notificationService';
import { AIProviderType } from '../../utils/types';
import { Section } from '../common/Section';
import { Button } from '../ui/Button';
import { Label } from '../ui/Label';
import { ToggleSwitch } from '../ui/ToggleSwitch';
import { cn, inputClasses } from '../ui/utils';

const EMPTY = { name: '', type: 'gemini' as AIProviderType, apiKey: '', models: '' };

export const AdminProviders: FC = () => {
    const { openConfirmationModal } = useDashboard();
    const { data: providers, error, reload } = useLoad(adminService.getProviders);
    const [form, setForm] = useState(EMPTY);
    const [available, setAvailable] = useState<string[]>([]);
    const [isBusy, setIsBusy] = useState(false);

    const run = async (action: () => Promise<unknown>) => {
        setIsBusy(true);
        await action().then(reload, (e: Error) => notificationService.error(e.message));
        setIsBusy(false);
    };
    const add = (e: FormEvent) => {
        e.preventDefault();
        void run(async () => {
            await adminService.createProvider({ ...form, name: form.name.trim(), models: form.models.split(',').map(m => m.trim()).filter(Boolean) });
            setForm(EMPTY);
            setAvailable([]);
        });
    };
    const field = cn(inputClasses, 'mt-1');

    return (
        <div className="space-y-6">
            <Section title="Shared AI keys" description="Everyone without a key of their own uses these. You pay for what they use, up to the daily limit per person.">
                {error && <p className="text-sm text-destructive">{error}</p>}
                {providers?.length === 0 && <p className="text-sm text-muted-foreground">No shared keys. People have to add their own to use AI.</p>}
                <ul className="divide-y divide-border">
                    {providers?.map(provider => (
                        <li key={provider.id} className="py-3 flex items-center gap-4">
                            <div className="min-w-0 flex-1">
                                <p className="font-medium">{provider.name}</p>
                                <p className="text-sm text-muted-foreground truncate">{provider.type}, key {provider.keyUnreadable ? 'unreadable (delete and add it again)' : provider.apiKeyMasked}, {provider.config?.models?.join(', ') || 'no models'}</p>
                            </div>
                            <ToggleSwitch label="On" enabled={provider.enabled} disabled={isBusy} onChange={enabled => run(() => adminService.toggleProvider(provider.id, enabled))} />
                            <Button
                                variant="outline" size="sm" disabled={isBusy}
                                onClick={() => openConfirmationModal({ title: `Delete ${provider.name}?`, message: 'People who rely on this key lose AI until there is another one.', onConfirm: () => run(() => adminService.deleteProvider(provider.id)) })}
                            >
                                Delete
                            </Button>
                        </li>
                    ))}
                </ul>
            </Section>
            <Section title="Add a shared key">
                <form onSubmit={add} className="space-y-4 max-w-md">
                    <div>
                        <Label htmlFor="provider-type">Provider</Label>
                        <select id="provider-type" value={form.type} onChange={e => { setForm({ ...form, type: e.target.value as AIProviderType, models: '' }); setAvailable([]); }} className={field}>
                            <option value="gemini">Google Gemini</option>
                            <option value="openai">OpenAI</option>
                            <option value="anthropic">Anthropic</option>
                        </select>
                    </div>
                    <div>
                        <Label htmlFor="provider-name">Name</Label>
                        <input id="provider-name" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required maxLength={100} className={field} />
                    </div>
                    <div>
                        <Label htmlFor="provider-key">API key</Label>
                        <input id="provider-key" type="password" value={form.apiKey} onChange={e => setForm({ ...form, apiKey: e.target.value })} required autoComplete="off" className={field} />
                    </div>
                    <div>
                        <Label htmlFor="provider-models">Models people may use, separated by commas</Label>
                        <input id="provider-models" list="provider-model-list" value={form.models} onChange={e => setForm({ ...form, models: e.target.value })} required className={field} />
                        <datalist id="provider-model-list">{available.map(id => <option key={id} value={id} />)}</datalist>
                        <Button
                            type="button" variant="link" size="sm" className="px-0" disabled={!form.apiKey}
                            onClick={() => listModels(form.type, { apiKey: form.apiKey }).then(models => { setAvailable(models.map(m => m.id)); notificationService.success(`${models.length} models found. Type to pick one.`); }, (e: Error) => notificationService.error(e.message))}
                        >
                            Check the key and list its models
                        </Button>
                    </div>
                    <Button type="submit" disabled={isBusy}>Add key</Button>
                </form>
            </Section>
        </div>
    );
};
