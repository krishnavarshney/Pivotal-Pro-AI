import { describe, expect, it } from 'vitest';
import { addDays, addMonths, countDays, dayExtent, monthsBetween, rangePresets, weeksOf } from './days';

describe('days', () => {
    it('steps over months, leap days and clock changes', () => {
        expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
        expect(addDays('2025-03-30', 1)).toBe('2025-03-31');
        expect(addMonths('2025-03-31', -1)).toBe('2025-02-28');
        expect(addMonths('2025-01-15', -1)).toBe('2024-12-15');
        expect(countDays('2025-01-01', '2025-12-31')).toBe(365);
        expect(monthsBetween('2024-11-30', '2025-02-01')).toEqual(['2024-11', '2024-12', '2025-01', '2025-02']);
    });

    it('lays a month out from Monday', () => {
        const weeks = weeksOf('2025-06'); // starts on a Sunday, ends on a Monday
        expect(weeks).toHaveLength(6);
        expect(weeks[0]).toEqual([null, null, null, null, null, null, '2025-06-01']);
        expect(weeks[5][0]).toBe('2025-06-30');
        expect(weeks.flat().filter(Boolean)).toHaveLength(30);
    });

    it('counts presets from the last day in the data and leaves out what is longer than it', () => {
        const presets = rangePresets('2023-06-10', '2024-12-30');
        expect(presets.find(preset => preset.label === 'Last 7 days')).toMatchObject({ from: '2024-12-24', to: '2024-12-30' });
        expect(presets.find(preset => preset.label === 'Last 3 months')).toMatchObject({ from: '2024-10-01' });
        expect(presets.filter(preset => /^\d+$/.test(preset.label))).toEqual([{ label: '2024', from: '2024-01-01', to: '2024-12-30' }, { label: '2023', from: '2023-06-10', to: '2023-12-31' }]);
        expect(rangePresets('2025-01-01', '2025-01-20').map(preset => preset.label)).toEqual(['Last 7 days']);
    });

    it('finds the first and last day among other values', () => {
        expect(dayExtent(['2025-03-02 14:00:00', null, 'n/a', '2025-01-09'])).toEqual(['2025-01-09', '2025-03-02']);
        expect(dayExtent([null, 5])).toBeNull();
    });
});
