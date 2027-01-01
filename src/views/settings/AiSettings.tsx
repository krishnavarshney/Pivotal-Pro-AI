import { TextShimmer } from '../../components/arc/TextShimmer';
import { FC, useEffect, useState } from 'react';
import { Section } from '../../components/common/Section';
import { Button } from '../../components/ui/Button';
import { Label } from '../../components/ui/Label';
import { ToggleSwitch } from '../../components/ui/ToggleSwitch';
import { useDashboard } from '../../contexts/DashboardProvider';
import { DEFAULT_OLLAMA_URL, listModels } from '../../services/aiProvider';
import { notificationService } from '../../services/notificationService';
import { AIConfig, AIProviderType } from '../../utils/types';
import anthropicIcon from '../../components/icons/anthropic.svg';
import geminiIcon from '../../components/icons/gemini-color.svg';
import ollamaIcon from '../../components/icons/ollama.svg';
import openaiIcon from '../../components/icons/openai.svg';
import { SelectField } from '../../components/ui/SelectField';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/ui/Tabs';
import { Input } from '../../components/ui/Input';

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
            <Tabs value={active} onValueChange={id => setActive(id as AIProviderType)}>
            <TabsList aria-label="Provider" className="mb-8 grid grid-cols-2 gap-2 border-0 lg:grid-cols-4">
                {(Object.keys(PROVIDERS) as AIProviderType[]).map(id => (
                    <TabsTrigger key={id} value={id} className="mb-0 h-auto justify-start rounded-lg border border-border p-3 text-left font-medium text-foreground hover:bg-accent data-[state=active]:bg-primary/5">
                        <span className="bg-white rounded p-0.5"><img src={PROVIDERS[id].icon} alt="" className="w-5 h-5" /></span>
                        <span className="flex-1">{PROVIDERS[id].name}</span>
                        {draft.activeProvider === id && <span className="text-xs text-primary">In use</span>}
                    </TabsTrigger>
                ))}
            </TabsList>
            <TabsContent value={active} className="space-y-6 max-w-md">
                <ToggleSwitch label={`Use ${PROVIDERS[active].name}`} enabled={provider.enabled} onChange={enabled => update({ enabled })} />
                {active === 'ollama' ? (
                    <div>
                        <Label htmlFor="ollama-url">Address</Label>
                        <Input id="ollama-url" value={provider.baseUrl || ''} placeholder={DEFAULT_OLLAMA_URL} onChange={e => update({ baseUrl: e.target.value })} className="mt-1" />
                        <p className="text-xs text-muted-foreground mt-1.5">Runs on your own computer, so nothing leaves it. Start it with <code>OLLAMA_ORIGINS={window.location.origin}</code> so this page may reach it.</p>
                    </div>
                ) : (
                    <div>
                        <Label htmlFor="ai-key">API key</Label>
                        <Input id="ai-key" type="password" autoComplete="off" value={provider.apiKey || ''} onFocus={e => e.target.select()} onChange={e => update({ apiKey: e.target.value })} className="mt-1" />
                        <p className="text-xs text-muted-foreground mt-1.5">Stored encrypted on the server and only used for your requests. Leave it empty to use the shared key, if this site has one.</p>
                    </div>
                )}
                <div>
                    <Label htmlFor="ai-model">Model</Label>
                    <div className="flex gap-2 mt-1">
                        <SelectField id="ai-model" value={selected} placeholder={provider.models.length > 0 ? 'Choose a model' : 'List the models first'} options={provider.models.map(model => [model.id, model.name])} onChange={id => setDraft({ ...draft, activeProvider: active, activeModelId: id })} />
                        <Button variant="outline" onClick={loadModels} disabled={busy !== null} className="whitespace-nowrap">{busy === 'models' ? 'Loading...' : 'List models'}</Button>
                    </div>
                </div>
                <Button onClick={save} disabled={busy !== null}>{busy === 'save' ? 'Saving...' : 'Save'}</Button>
            </TabsContent>
            </Tabs>
        </Section>
    );
};
