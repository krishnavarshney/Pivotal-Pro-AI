import { expect, it, vi } from 'vitest';
import { useDashboardAI } from './useDashboardAI';

vi.mock('../../services/notificationService', () => ({ notificationService: { error: () => {} } }));
vi.mock('../../services/aiService', () => ({
    getChatResponseStream: async function* () {
        yield 'Sales rose ';
        yield 'in the';
        throw new Error('The answer was cut off.');
    },
}));

it('keeps the text already written when the answer breaks off', async () => {
    let history: any[] = [];
    // It uses no React hooks, so it can be called as it is
    const { sendAiChatMessage } = useDashboardAI({
        aiConfig: {}, aiChatHistory: history, widgets: [],
        setAiChatHistory: (update: any) => { history = update(history); },
        dataContext: { blendedFields: { dimensions: [], measures: [] }, getSampleRows: () => [] },
    } as any);
    await sendAiChatMessage('Why?');
    expect(history).toHaveLength(2);
    expect(history[1]).toMatchObject({ role: 'assistant', content: 'Sales rose in the\n\nError: The answer was cut off.', isStreaming: false });
});
