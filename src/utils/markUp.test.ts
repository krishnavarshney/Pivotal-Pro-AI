import { describe, expect, it } from 'vitest';
import { findColourParts, findPlace, placeNotes } from './markUp';
import { ChartType } from './types';

describe('a note', () => {
    it('stays on its month when the chart shows quarters, years or weeks', () => {
        expect(findPlace('2024-05', { labels: ['2024-04', '2024-05'], hasDates: true })).toBe(1);
        expect(findPlace('2024-05', { labels: ['2024-Q1', '2024-Q2'], hasDates: true })).toBe(1);
        expect(findPlace('2024-05', { labels: ['2023', '2024'], hasDates: true })).toBe(1);
        expect(findPlace('2024-Q2', { labels: ['2024-03', '2024-04', '2024-05'], hasDates: true })).toBe(1);
        expect(findPlace('2024-01-03', { labels: ['2024-W01', '2024-W02'], hasDates: true })).toBe(0);
        expect(findPlace('2022', { labels: ['2023', '2024'], hasDates: true })).toBe(-1);
    });
    it('is numbered by its place, and left out when its bar is gone', () => {
        const notes = [{ id: 'a', label: 'West', text: 'x' }, { id: 'b', label: 'East', text: 'y' }, { id: 'c', label: 'Gone', text: 'z' }];
        expect(placeNotes(notes, { labels: ['East', 'West'] }).map(({ id, number }) => [id, number])).toEqual([['b', 1], ['a', 2]]);
        expect(findPlace('7', { labels: [5, 7] })).toBe(1);
    });
});

it('offers each bar a colour only when there is one series', () => {
    const data = (count: number): any => ({ labels: ['East', 'West'], datasets: Array.from({ length: count }, (_unused, i) => ({ label: `S${i}`, data: [] })) });
    const names = (chartType: ChartType, count: number) => findColourParts({ chartType }, data(count)).map(({ key }) => key);
    expect(names(ChartType.BAR, 1)).toEqual(['series:S0', 'East', 'West']);
    expect(names(ChartType.BAR, 2)).toEqual(['series:S0', 'series:S1']);
    expect(names(ChartType.PIE, 1)).toEqual(['East', 'West']);
});
