import { AIConfig, AIModel, AIProviderType, AiChatMessage } from '../utils/types';
import { api, ApiError, request } from './http';

const DEFAULT_MODEL = 'gemini-flash-latest';
export const DEFAULT_OLLAMA_URL = 'http://localhost:11434';
/** The server refuses more, and old turns rarely matter. */
const MAX_HISTORY = 40;

/** Names used by Gemini's schema format. The server translates for the other providers. */
export const Type = {
    OBJECT: 'OBJECT', ARRAY: 'ARRAY', STRING: 'STRING', NUMBER: 'NUMBER', INTEGER: 'INTEGER', BOOLEAN: 'BOOLEAN',
} as const;

export interface AIRequestOptions {
    systemInstruction?: string;
    responseSchema?: any;
    temperature?: number;
    jsonMode?: boolean;
}

// --- Settings ---

const withDefaults = (config: Partial<AIConfig> | null): AIConfig => {
    const provider = (id: AIProviderType, enabled = false) => ({ enabled, models: [], ...config?.providers?.[id] });
    const gemini = provider('gemini', true);
    if (gemini.models.length === 0) gemini.models = [{ id: DEFAULT_MODEL, name: 'Gemini Flash (latest)', providerId: 'gemini' }];
    return {
        sharedProviders: config?.sharedProviders,
        activeProvider: config?.activeProvider || 'gemini',
        activeModelId: config?.activeModelId || DEFAULT_MODEL,
        providers: { gemini, openai: provider('openai'), anthropic: provider('anthropic'), ollama: provider('ollama') },
    };
};

/** Whether a request can succeed, so buttons that need AI are only shown then. */
export const isAiReady = (config: AIConfig | null): boolean => {
    if (!config) return false;
    const { activeProvider: id, activeModelId, providers, sharedProviders } = config;
    const provider = providers[id];
    return Boolean(provider?.enabled && activeModelId && (id === 'ollama' || provider.apiKey || sharedProviders?.includes(id)));
};

export const getAiConfig = async () => withDefaults(await api<Partial<AIConfig>>('/ai/config'));

/** Returns the saved settings, with the keys masked by the server. */
export const saveAiConfig = async (config: AIConfig) => withDefaults(await api<Partial<AIConfig>>('/ai/config', { method: 'PUT', body: config }));

export const listModels = async (provider: AIProviderType, { apiKey, baseUrl }: { apiKey?: string; baseUrl?: string }): Promise<AIModel[]> => {
    const models = provider === 'ollama'
        ? (await (await ollama(baseUrl, '/api/tags')).json()).models.map((m: { name: string }) => ({ id: m.name, name: m.name }))
        : (await api<{ models: { id: string; name: string }[] }>('/ai/models', { method: 'POST', body: { provider, apiKey: apiKey || undefined } })).models;
    return models.map((m: { id: string; name: string }) => ({ ...m, providerId: provider }));
};

// --- Requests ---

/** Ollama runs on the user's own machine, so only the browser can reach it. */
const ollama = async (baseUrl: string | undefined, path: string, body?: object): Promise<Response> => {
    const url = (baseUrl || DEFAULT_OLLAMA_URL).replace(/\/+$/, '');
    const response = await fetch(url + path, body && { method: 'POST', body: JSON.stringify(body) }).catch(() => {
        throw new Error(`Ollama does not answer at ${url}. Start it with OLLAMA_ORIGINS=${window.location.origin} so this page may use it.`);
    });
    if (!response.ok) throw new Error(`Ollama answered with an error (${response.status}).`);
    return response;
};

const buildRequest = (config: AIConfig, prompt: string | AiChatMessage[], options: AIRequestOptions) => {
    const { activeProvider: provider, activeModelId: model } = config;
    if (!config.providers[provider]?.enabled) throw new Error('This AI provider is turned off. Turn it on in Settings, under AI.');
    const messages = typeof prompt === 'string'
        ? [{ role: 'user', content: prompt }]
        : prompt.filter(m => m.content).slice(-MAX_HISTORY).map(({ role, content }) => ({ role, content }));
    // Providers require the user to speak first
    while (messages.length > 0 && messages[0].role !== 'user') messages.shift();
    const { systemInstruction: system, responseSchema: schema, jsonMode: json, temperature } = options;
    const wantsJson = Boolean(schema || json);
    return {
        provider,
        baseUrl: config.providers.ollama.baseUrl,
        cloudBody: { provider, model: model || undefined, messages, system, schema, json: wantsJson || undefined, temperature },
        ollamaBody: {
            model,
            messages: system ? [{ role: 'system', content: system }, ...messages] : messages,
            options: { temperature },
            format: wantsJson ? 'json' : undefined,
        },
    };
};

export const generate = async (config: AIConfig, prompt: string | AiChatMessage[], options: AIRequestOptions = {}): Promise<string> => {
    const { provider, baseUrl, cloudBody, ollamaBody } = buildRequest(config, prompt, options);
    if (provider === 'ollama') return (await (await ollama(baseUrl, '/api/chat', { ...ollamaBody, stream: false })).json()).message.content;
    return (await api<{ text: string }>('/ai/generate', { method: 'POST', body: cloudBody })).text;
};

/** Models like to wrap JSON in a code block or an object, even when told not to. */
export const parseJson = <T>(text: string): T => {
    try {
        return JSON.parse(text.replace(/^\s*```(?:json)?|```\s*$/g, ''));
    } catch {
        throw new Error('The AI gave an answer that could not be read. Try again.');
    }
};

export const generateJson = async <T>(config: AIConfig, prompt: string | AiChatMessage[], options: AIRequestOptions): Promise<T> =>
    parseJson<T>(await generate(config, prompt, options));

export const generateList = async <T>(config: AIConfig, prompt: string, options: AIRequestOptions): Promise<T[]> => {
    const answer = await generateJson<any>(config, prompt, options);
    const list = Array.isArray(answer) ? answer : Object.values(answer || {}).find(Array.isArray);
    if (!list) throw new Error('The AI gave an answer that could not be read. Try again.');
    return list as T[];
};

/** Splits a streamed body on `separator`, also when a piece arrives in two chunks. */
async function* readParts(response: Response, separator: string): AsyncGenerator<string> {
    const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = '';
    for (;;) {
        const { value, done } = await reader.read();
        buffer += value ?? '';
        const parts = buffer.split(separator);
        buffer = done ? '' : parts.pop()!;
        for (const part of parts) if (part.trim()) yield part;
        if (done) return;
    }
}

export async function* generateStream(config: AIConfig, prompt: string | AiChatMessage[], options: AIRequestOptions = {}): AsyncGenerator<string> {
    const { provider, baseUrl, cloudBody, ollamaBody } = buildRequest(config, prompt, options);
    if (provider === 'ollama') {
        for await (const line of readParts(await ollama(baseUrl, '/api/chat', { ...ollamaBody, stream: true }), '\n')) {
            const text = JSON.parse(line).message?.content;
            if (text) yield text;
        }
        return;
    }
    const response = await request('/ai/generate/stream', { method: 'POST', body: cloudBody });
    for await (const event of readParts(response, '\n\n')) {
        const { text, error } = JSON.parse(event.replace(/^data: /, ''));
        if (error) throw new ApiError(error, 502);
        yield text;
    }
}
