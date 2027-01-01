export type SliderValue = number | [number, number];

export const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** The nearest step from `min`, never outside. The rounding takes away what 0.1 + 0.2 leaves behind. */
export const toStep = (value: number, min: number, max: number, step: number) =>
    value >= max ? max : clamp(Number((min + Math.round((value - min) / step) * step).toPrecision(12)), min, max);

/** The handle to take for a press at `at`. When both lie on the same spot, the one that can move there. */
export const closestHandle = (values: number[], at: number) => {
    if (values.length === 1) return 0;
    const low = Math.abs(at - values[0]);
    const high = Math.abs(at - values[1]);
    if (low === high) return at < values[0] ? 0 : 1;
    return low < high ? 0 : 1;
};

/** Two handles can meet and never pass each other. */
export const moveHandle = (values: number[], handle: number, wanted: number, min: number, max: number) => {
    const low = handle === 1 ? values[0] : min;
    const high = handle === 0 && values.length > 1 ? values[1] : max;
    return values.map((item, i) => (i === handle ? clamp(wanted, low, high) : item));
};
