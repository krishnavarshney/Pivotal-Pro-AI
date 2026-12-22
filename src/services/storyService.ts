import { Story } from '../utils/types';
import { api } from './http';

const toBody = ({ title, description, author, pages }: Partial<Story>) => ({ title, description, author, pages });

export const storyService = {
    getAll: (workspaceId: string) => api<Story[]>(`/workspaces/${workspaceId}/stories`),
    create: (workspaceId: string, story: Partial<Story>) =>
        api<Story>(`/workspaces/${workspaceId}/stories`, { method: 'POST', body: toBody(story) }),
    update: (id: string, story: Partial<Story>) => api<Story>(`/stories/${id}`, { method: 'PUT', body: toBody(story) }),
    delete: (id: string) => api(`/stories/${id}`, { method: 'DELETE' }),
};
