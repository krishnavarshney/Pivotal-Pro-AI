import { TextShimmer } from '../../components/arc/TextShimmer';
import { FC, useEffect, useState } from 'react';
import { Section } from '../../components/common/Section';
import { Button } from '../../components/ui/Button';
import { Label } from '../../components/ui/Label';
import { ToggleSwitch } from '../../components/ui/ToggleSwitch';
import { cn, inputClasses } from '../../components/ui/utils';
import { useDashboard } from '../../contexts/DashboardProvider';
import { DEFAULT_OLLAMA_URL, listModels } from '../../services/aiProvider';
import { notificationService } from '../../services/notificationService';
import { AIConfig, AIProviderType } from '../../utils/types';
import anthropicIcon from '../../components/icons/anthropic.svg';
import geminiIcon from '../../components/icons/gemini-color.svg';
import ollamaIcon from '../../components/icons/ollama.svg';
import openaiIcon from '../../components/icons/openai.svg';

const PROVIDERS: Record<AIProviderType, { name: string; icon: string }> = {
    gemini: { name: 'Google Gemini', icon: geminiIcon },
    openai: { name: 'OpenAI', icon: openaiIcon },
    anthropic: { name: 'Anthropic', icon: anthropicIcon },
    ollama: { name: 'Ollama', icon: ollamaIcon },
};

export const AiSettings: FC = () => {
    const { aiConfig, saveAiConfig, aiConfigError, reloadAiConfig } = useDashboard();
    const [draft, setDraft] = useState<AIConfig | null>(null);
    const [active, setActive] = useState<AIProviderType>('gemini');
    const [busy, setBusy] = useState<'models' | 'save' | null>(null);

    useEffect(() => {
        if (!aiConfig) return;
        setDraft(aiConfig);
        setActive(aiConfig.activeProvider);
    }, [aiConfig]);

    if (!draft && aiConfigError) return (
        <div role="alert" className="space-y-3">
            <p>The AI settings could not be loaded. {aiConfigError}</p>
            <Button variant="outline" onClick={reloadAiConfig}>Try again</Button>
        </div>
    );
    if (!draft) return <TextShimmer>Loading...</TextShimmer>;

    const provider = draft.providers[active];
    const update = (changes: Partial<typeof provider>) => setDraft({ ...draft, providers: { ...draft.providers, [active]: { ...provider, ...changes } } });
    const selected = draft.activeProvider === active ? draft.activeModelId : '';

    const run = async (kind: 'models' | 'save', action: () => Promise<string>) => {
        setBusy(kind);
        try {
            notificationService.success(await action());
        } catch (e) {
            notificationService.error((e as Error).message);
        } finally {
            setBusy(null);
        }
    };
    const loadModels = () => run('models', async () => {
        const models = await listModels(active, provider);
        if (models.length === 0) throw new Error('It works, but there are no models to choose from.');
        update({ models });
        return `${models.length} models found.`;
    });
    const save = () => run('save', async () => {
        if (!draft.activeModelId) throw new Error('Choose a model first.');
        if (!draft.providers[draft.activeProvider].enabled) throw new Error(`Turn ${PROVIDERS[draft.activeProvider].name} on first, or choose a model from another provider.`);
        await saveAiConfig(draft);
        return 'AI settings saved.';
    });

    return (
        <Section title="AI provider" description="Used for chat, suggestions and summaries. Field names, a few sample rows and the numbers in a chart are sent to the provider you choose.">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 mb-8" role="tablist" aria-label="Provider">
                {(Object.keys(PROVIDERS) as AIProviderType[]).map(id => (
                    <button
                        key={id} role="tab" aria-selected={active === id} onClick={() => setActive(id)}
                        className={cn('flex items-center gap-2 p-3 rounded-lg border text-sm font-medium text-left', active === id ? 'border-primary bg-primary/5' : 'border-border hover:bg-accent')}
                    >
                        <span className="bg-white rounded p-0.5"><img src={PROVIDERS[id].icon} alt="" className="w-5 h-5" /></span>
                        <span className="flex-1">{PROVIDERS[id].name}</span>
                        {draft.activeProvider === id && <span className="text-xs text-primary">In use</span>}
                    </button>
                ))}
            </div>
            <div className="space-y-6 max-w-md">
                <ToggleSwitch label={`Use ${PROVIDERS[active].name}`} enabled={provider.enabled} onChange={enabled => update({ enabled })} />
                {active === 'ollama' ? (
                    <div>
                        <Label htmlFor="ollama-url">Address</Label>
                        <input id="ollama-url" value={provider.baseUrl || ''} placeholder={DEFAULT_OLLAMA_URL} onChange={e => update({ baseUrl: e.target.value })} className={cn(inputClasses, 'mt-1')} />
                        <p className="text-xs text-muted-foreground mt-1.5">Runs on your own computer, so nothing leaves it. Start it with <code>OLLAMA_ORIGINS={window.location.origin}</code> so this page may reach it.</p>
                    </div>
                ) : (
                    <div>
                        <Label htmlFor="ai-key">API key</Label>
                        <input id="ai-key" type="password" autoComplete="off" value={provider.apiKey || ''} onFocus={e => e.target.select()} onChange={e => update({ apiKey: e.target.value })} className={cn(inputClasses, 'mt-1')} />
                        <p className="text-xs text-muted-foreground mt-1.5">Stored encrypted on the server and only used for your requests. Leave it empty to use the shared key, if this site has one.</p>
                    </div>
                )}
                <div>
                    <Label htmlFor="ai-model">Model</Label>
                    <div className="flex gap-2 mt-1">
                        <select id="ai-model" value={selected} onChange={e => setDraft({ ...draft, activeProvider: active, activeModelId: e.target.value })} className={inputClasses}>
                            <option value="" disabled>{provider.models.length > 0 ? 'Choose a model' : 'List the models first'}</option>
                            {provider.models.map(model => <option key={model.id} value={model.id}>{model.name}</option>)}
                        </select>
                        <Button variant="outline" onClick={loadModels} disabled={busy !== null} className="whitespace-nowrap">{busy === 'models' ? 'Loading...' : 'List models'}</Button>
                    </div>
                </div>
                <Button onClick={save} disabled={busy !== null}>{busy === 'save' ? 'Saving...' : 'Save'}</Button>
            </div>
        </Section>
    );
};
