const BARS = 30;
/** Places of a handle inside one bar. */
const PLACES = 4;

export interface NumberRange {
    min: number;
    max: number;
    /** Rows in each bar, from low to high. */
    bars: number[];
    /** A few whole numbers, such as a rating from 1 to 5: each has a bar of its own. */
    isDiscrete: boolean;
    /** Handles stand on 0 to `places`. Whole steps, so both ends can always be reached again. */
    places: number;
}

export const readNumberRange = (values: Iterable<unknown>): NumberRange | null => {
    const numbers: number[] = [];
    let [min, max, isWhole] = [Infinity, -Infinity, true];
    for (const value of values) {
        if (typeof value !== 'number' || !Number.isFinite(value)) continue;
        numbers.push(value);
        if (value < min) min = value;
        if (value > max) max = value;
        if (isWhole && !Number.isInteger(value)) isWhole = false;
    }
    if (numbers.length === 0) return null;
    const span = max - min;
    const isDiscrete = isWhole && span < BARS;
    const bars = new Array<number>(isDiscrete ? span + 1 : BARS).fill(0);
    for (const value of numbers) bars[isDiscrete ? value - min : Math.min(BARS - 1, Math.floor(((value - min) / span) * BARS) || 0)]++;
    return { min, max, bars, isDiscrete, places: isDiscrete ? span : BARS * PLACES };
};

/** The value at a place, rounded to what the range needs. The ends are exact, or a filter would drop the lowest and the highest row. */
export const valueAt = ({ min, max, places }: NumberRange, place: number): number => {
    if (place <= 0) return min;
    if (place >= places) return max;
    const digits = Math.min(12, Math.max(0, 3 - Math.ceil(Math.log10(max - min))));
    return Math.min(max, Math.max(min, Number((min + ((max - min) * place) / places).toFixed(digits))));
};

export const placeOf = ({ min, max, places }: NumberRange, value: number): number =>
    max === min ? 0 : Math.min(places, Math.max(0, Math.round(((value - min) / (max - min)) * places)));
