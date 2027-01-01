import { describe, expect, it } from 'vitest';
import { calculateDimensionStats } from './statistics';

describe('calculateDimensionStats', () => {
    it('counts the values of a category, the most frequent first', () => {
        const stats = calculateDimensionStats(['Cafe', 'Online', 'Online', null, undefined, 'Online', 'Cafe']);
        expect(stats.topValues).toEqual([{ value: 'Online', count: 3 }, { value: 'Cafe', count: 2 }]);
        expect(stats).toMatchObject({ count: 5, missing: 2, unique: 2 });
    });
});
