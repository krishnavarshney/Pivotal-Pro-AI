import { describe, expect, it } from 'vitest';
import { AIConfig, AIProviderConfig, AIProviderType } from '../utils/types';
import { isAiReady } from './aiProvider';

const config = (id: AIProviderType, provider: Partial<AIProviderConfig> = {}, rest: Partial<AIConfig> = {}): AIConfig => {
    const off = { enabled: false, models: [] };
    return {
        activeProvider: id,
        activeModelId: 'a-model',
        providers: { gemini: off, openai: off, anthropic: off, ollama: off, [id]: { enabled: true, models: [], ...provider } },
        ...rest,
    };
};

describe('isAiReady', () => {
    it('needs a key, the site\'s key, or Ollama', () => {
        expect(isAiReady(config('gemini'))).toBe(false);
        expect(isAiReady(config('gemini', { apiKey: '••••1234' }))).toBe(true);
        expect(isAiReady(config('gemini', {}, { sharedProviders: ['gemini'] }))).toBe(true);
        expect(isAiReady(config('openai', {}, { sharedProviders: ['gemini'] }))).toBe(false);
        expect(isAiReady(config('ollama'))).toBe(true);
    });

    it('needs the provider on and a model chosen', () => {
        expect(isAiReady(null)).toBe(false);
        expect(isAiReady(config('ollama', { enabled: false }))).toBe(false);
        expect(isAiReady(config('ollama', {}, { activeModelId: '' }))).toBe(false);
    });
});
