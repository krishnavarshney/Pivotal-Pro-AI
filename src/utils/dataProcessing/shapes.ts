/** Between two values, as spreadsheets do: the median of 1, 2, 3 and 4 is 2.5 */
export const quantile = (sorted: ArrayLike<number>, fraction: number): number => {
    const position = (sorted.length - 1) * fraction;
    const below = sorted[Math.floor(position)];
    return below + (sorted[Math.ceil(position)] - below) * (position % 1);
};

/** Splits 100 squares by share. What rounding leaves over goes to the largest remainders, so there are always 100. */
export const toSquares = (values: number[]): number[] => {
    const total = values.reduce((sum, value) => sum + value, 0);
    const shares = values.map(value => (value / total) * 100);
    const squares = shares.map(Math.floor);
    const left = 100 - squares.reduce((sum, count) => sum + count, 0);
    shares.map((share, i) => ({ i, rest: share - squares[i] })).sort((a, b) => b.rest - a.rest).slice(0, left).forEach(({ i }) => { squares[i]++; });
    return squares;
};

export const RIDGE_POINTS = 80;

/** How many values lie around each of 80 places from `from` to `to`, smoothed, with the highest place at 1. */
export const toRidge = (sorted: ArrayLike<number>, from: number, to: number): number[] => {
    const width = (to - from) / (RIDGE_POINTS - 1);
    const counts = new Array<number>(RIDGE_POINTS).fill(0);
    let n = 0;
    let sum = 0;
    let squares = 0;
    for (let i = 0; i < sorted.length; i++) {
        const value = sorted[i];
        if (value < from || value > to) continue;
        counts[Math.round((value - from) / width)]++;
        n++;
        sum += value - from;
        squares += (value - from) ** 2;
    }
    if (n === 0) return counts;
    // Silverman's rule: smoother for few values, and an outlier does not flatten the rest
    const deviation = Math.sqrt(Math.max(0, squares / n - (sum / n) ** 2));
    const middle = (quantile(sorted, 0.75) - quantile(sorted, 0.25)) / 1.34;
    const bandwidth = Math.max(0.9 * (middle > 0 ? Math.min(deviation, middle) : deviation) * n ** -0.2, width);
    const heights = counts.map((_count, at) => counts.reduce((height, count, i) => (count ? height + count * Math.exp(-0.5 * (((at - i) * width) / bandwidth) ** 2) : height), 0));
    const highest = Math.max(...heights);
    return heights.map(height => height / highest);
};

/** Moves labels up or down until none overlap, and keeps their order. */
export const spread = (places: number[], gap: number, top: number, bottom: number): number[] => {
    const order = places.map((_place, i) => i).sort((a, b) => places[a] - places[b]);
    // Too many for the room: closer together is better than outside
    const step = Math.min(gap, order.length > 1 ? (bottom - top) / (order.length - 1) : gap);
    const result = [...places];
    order.forEach((i, n) => { result[i] = Math.max(places[i], n === 0 ? top : result[order[n - 1]] + step); });
    let limit = bottom;
    for (const i of [...order].reverse()) {
        result[i] = Math.min(result[i], limit);
        limit = result[i] - step;
    }
    return result;
};
