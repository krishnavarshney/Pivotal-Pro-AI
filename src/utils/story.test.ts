import { expect, it } from 'vitest';
import { createEmptyStory, hasUnsavedChanges } from './story';
import { Story } from './types';

const saved: Story = { id: 's', title: 'Sales', description: '', pages: [{ id: '1', type: 'text', title: 'One' }] };

it('knows when a story has changes that are not saved', () => {
    expect(hasUnsavedChanges({ ...saved }, [saved])).toBe(false);
    expect(hasUnsavedChanges({ ...saved, title: 'Costs' }, [saved])).toBe(true);
    expect(hasUnsavedChanges({ ...saved, pages: [{ ...saved.pages[0], annotation: 'Text' }] }, [saved])).toBe(true);
    expect(hasUnsavedChanges({ ...saved, pages: [] }, [saved])).toBe(true);
});

it('does not count a new story without slides as work', () => {
    const story = createEmptyStory('Asha');
    expect(hasUnsavedChanges(story, [saved])).toBe(false);
    expect(hasUnsavedChanges({ ...story, pages: saved.pages }, [saved])).toBe(true);
});
