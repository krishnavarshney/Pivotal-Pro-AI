import { expect, it } from 'vitest';
import { closestHandle, moveHandle, toStep } from './slider';

it('lands on a step, without rounding dust, and reaches the end when the steps do not', () => {
    expect(toStep(0.31, 0, 2, 0.1)).toBe(0.3);
    expect(toStep(-7.4, -50, 50, 1)).toBe(-7);
    expect(toStep(10, 0, 10, 3)).toBe(10);
    expect(toStep(99, 0, 10, 3)).toBe(10);
    expect(toStep(-5, 0, 10, 3)).toBe(0);
    expect(toStep(0.00000123, 0, 0.00001, 0.0000001)).toBe(0.0000012); // Written as 1e-7
});

it('takes the nearest handle, and the one that can move when both lie on the same spot', () => {
    expect(closestHandle([20, 80], 30)).toBe(0);
    expect(closestHandle([20, 80], 70)).toBe(1);
    expect(closestHandle([100, 100], 40)).toBe(0);
    expect(closestHandle([0, 0], 40)).toBe(1);
});

it('lets two handles meet but not pass', () => {
    expect(moveHandle([20, 80], 0, 90, 0, 100)).toEqual([80, 80]);
    expect(moveHandle([20, 80], 1, 5, 0, 100)).toEqual([20, 20]);
    expect(moveHandle([20], 0, 150, 0, 100)).toEqual([100]);
});
