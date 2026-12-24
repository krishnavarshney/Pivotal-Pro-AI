import { beforeEach, expect, it } from 'vitest';
import { Workspace } from '../utils/types';
import { ApiError } from './http';
import { WorkspaceSync } from './workspaceService';

let calls: string[];
let failures: Record<string, number>;
const send = async (path: string, options?: { method?: string }) => {
    const call = `${options?.method} ${path}`;
    calls.push(call);
    if (failures[call]) {
        const status = failures[call];
        delete failures[call];
        throw new ApiError('failed', status);
    }
};
const state = (title: string, widgets = ['w1']) => [{
    id: 'ws', name: 'W', pages: [{ id: 'p1', name: 'Page', layouts: {}, globalFilters: [], widgets: widgets.map(id => ({ id, pageId: 'p1', title, shelves: {} })) }],
}] as unknown as Workspace[];

beforeEach(() => {
    calls = [];
    failures = {};
});

it('sends only what changed', async () => {
    const sync = new WorkspaceSync(send as any);
    await sync.save(state('A'));
    expect(calls).toEqual(['POST /pages', 'POST /widgets']);
    await sync.save(state('A'));
    expect(calls).toHaveLength(2);
    await sync.save(state('B'));
    await sync.save(state('B', []));
    expect(calls.slice(2)).toEqual(['PATCH /widgets/w1', 'DELETE /widgets/w1']);
});

it('retries what failed on the next save', async () => {
    const sync = new WorkspaceSync(send as any);
    failures['POST /widgets'] = 500;
    await expect(sync.save(state('A'))).rejects.toThrow();
    await sync.save(state('A'));
    expect(calls).toEqual(['POST /pages', 'POST /widgets', 'POST /widgets']);
});

it('recovers when another tab already created or deleted the item', async () => {
    const sync = new WorkspaceSync(send as any);
    failures = { 'POST /pages': 409 };
    await sync.save(state('A'));
    failures = { 'PATCH /widgets/w1': 404 };
    await sync.save(state('B'));
    expect(calls).toEqual(['POST /pages', 'PATCH /pages/p1', 'POST /widgets', 'PATCH /widgets/w1', 'POST /widgets']);
});
