import * as _ from 'lodash-es';
import { v4 as newId } from 'uuid';
import { Story } from './types';

export const createEmptyStory = (author = 'Unknown'): Story => {
    const now = new Date().toISOString();
    return { id: newId(), title: 'Untitled story', pages: [], author, createdAt: now, updatedAt: now, description: '' };
};

const contentOf = (story: Story) => _.pick(story, 'title', 'description', 'pages');

/** Compares with the saved story, or with an empty one when it was never saved. */
export const hasUnsavedChanges = (story: Story, stories: Story[]): boolean =>
    !_.isEqual(contentOf(story), contentOf(stories.find(({ id }) => id === story.id) ?? createEmptyStory()));
