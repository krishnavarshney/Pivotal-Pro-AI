import { expect, it } from 'vitest';
import { restoreWidgets } from './restoreWidgets';
import { DashboardPage } from './types';

type Item = [id: string, x: number, y: number, w?: number, h?: number];
const page = (...items: Item[]) => ({
    id: 'p', name: 'Page',
    widgets: items.map(([id]) => ({ id })),
    layouts: { lg: items.map(([i, x, y, w = 12, h = 8]) => ({ i, x, y, w, h })) },
}) as unknown as DashboardPage;
const placesOf = ({ layouts }: DashboardPage) => Object.fromEntries(layouts.lg.map(({ i, x, y }) => [i, [x, y]]));

it('puts widgets back where they were', () => {
    const before = page(['a', 0, 0], ['b', 12, 0], ['c', 0, 8]);
    expect(restoreWidgets(page(['b', 12, 0]), before, ['a', 'c'])).toEqual(before);
});

it('keeps what was changed, added and deleted meanwhile', () => {
    const before = page(['a', 0, 0], ['b', 0, 8], ['c', 0, 16]);
    const now = { ...page(['a', 0, 0], ['new', 0, 8]), name: 'Renamed' };
    now.widgets[0] = { ...now.widgets[0], title: 'Changed' };
    const restored = restoreWidgets(now, before, ['b']);
    expect(restored.name).toBe('Renamed');
    expect(restored.widgets.map(w => w.id)).toEqual(['a', 'b', 'new']);
    expect(restored.widgets[0].title).toBe('Changed');
    expect(placesOf(restored).b).toEqual([0, 8]);
    expect(placesOf(restored).new[1]).toBeGreaterThanOrEqual(16);
});

it('moves the widgets back down that slid into the gap, also when they come first in the list', () => {
    const before = page(['chart', 0, 2], ['wide', 0, 10, 24], ['title', 0, 0, 24, 2]);
    expect(placesOf(restoreWidgets(page(['chart', 0, 0], ['wide', 0, 8, 24]), before, ['title']))).toEqual(placesOf(before));
});

it('does not undo a move that was made meanwhile', () => {
    const before = page(['a', 0, 0], ['b', 0, 8], ['c', 0, 16]);
    expect(placesOf(restoreWidgets(page(['c', 0, 0], ['b', 0, 8]), before, ['a']))).toMatchObject({ b: [0, 8], c: [0, 0] });
    expect(placesOf(restoreWidgets(page(['b', 12, 0], ['c', 0, 0]), before, ['a'])).b).toEqual([12, 0]);
});

it('does not add a widget twice that already came back', () => {
    const before = page(['a', 0, 0]);
    expect(restoreWidgets(before, before, ['a'])).toEqual(before);
});
