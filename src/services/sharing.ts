import { SharedPage, unpackPage } from '../utils/sharedPage';
import { compress } from './compress';
import { api, request, setLocalServer } from './http';
import { createLocalServer, memoryStore } from './localServer';

export interface Share { token: string; expiresAt: string | null; updatedAt: string }

/** The secret part of the address `/s/...`, when a shared page was opened. */
export const sharedToken = () => /^\/s\/([\w-]+)\/?$/.exec(window.location.pathname)?.[1] ?? null;
export const shareLink = ({ token }: Share) => `${window.location.origin}/s/${token}`;

export const findShare = async (pageId: string) => (await api<{ share: Share | null }>(`/pages/${pageId}/share`)).share;
export const endShare = (pageId: string) => api(`/pages/${pageId}/share`, { method: 'DELETE' });
export const savePage = async (pageId: string, page: SharedPage, days: number): Promise<Share> => {
    const response = await request(`/pages/${pageId}/share?days=${days}`, { method: 'PUT', body: await compress(page), headers: { 'Content-Type': 'application/gzip' } });
    return (await response.json()).share;
};

/** From here on the app works on the shared copy. What a visitor changes stays in this tab. */
export const openShared = async (token: string): Promise<{ savedAt: string }> => {
    const shared = await api<SharedPage>(`/shared/${token}`);
    const { tables, rows } = unpackPage(shared);
    const packed = await Promise.all(Array.from(rows, async ([id, data]) => [id, await compress(data)] as const));
    setLocalServer(createLocalServer(memoryStore(tables, new Map(packed))));
    return { savedAt: String(shared.savedAt) };
};
