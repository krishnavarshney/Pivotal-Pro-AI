import { FC, useEffect, useState } from 'react';
import Slider from 'rc-slider';
import { NumberRange, placeOf, valueAt } from '../../utils/numberRange';
import './arc.css';
import styles from './HistogramSlider.module.css';

interface Props {
    label: string;
    range: NumberRange;
    /** Null is everything. */
    value: [number, number] | null;
    format: (value: number) => string;
    onChange: (value: [number, number] | null) => void;
}

/** Two handles under bars that show where the values are. It reports when a handle is let go. */
export const HistogramSlider: FC<Props> = ({ label, range, value, format, onChange }) => {
    const [draft, setDraft] = useState<number[] | null>(null);
    useEffect(() => setDraft(null), [value, range]);
    const { bars, isDiscrete, places } = range;
    const [from, to] = draft ?? (value ? value.map(item => placeOf(range, item)) : [0, places]);
    // While nothing moves, show what the filter says and not what the nearest place would
    const [low, high] = draft || !value ? [valueAt(range, from), valueAt(range, to)] : value;
    const tallest = Math.max(...bars);
    const half = isDiscrete ? 50 / bars.length : 0;
    const cut = (place: number) => (isDiscrete ? (place / bars.length) * 100 : (place / places) * 100);
    const columns = bars.map((count, i) => <span key={i} className={styles.bar} style={{ height: `${count && Math.max(4, (count / tallest) * 100)}%` }} />);

    return (
        <div className={`arc flex h-full flex-col justify-center px-6 py-3 [container-type:size] ${draft ? styles.isDragging : ''}`}>
            <div className="relative mb-1 hidden max-h-28 min-h-0 flex-1 [@container(min-height:110px)]:block" aria-hidden="true">
                <div className={styles.bars}>{columns}</div>
                <div className={`${styles.bars} ${styles.lit}`} style={{ clipPath: `inset(0 ${100 - cut(isDiscrete ? to + 1 : to)}% 0 ${cut(from)}%)` }}>{columns}</div>
            </div>
            <div style={{ paddingInline: `${half}%` }}>
                <Slider
                    range min={0} max={places || 1} value={[from, to]} disabled={places === 0}
                    onChange={next => setDraft(next as number[])}
                    onChangeComplete={next => {
                        const [first, last] = next as number[];
                        onChange(first === 0 && last === places ? null : [valueAt(range, first), valueAt(range, last)]);
                    }}
                    ariaLabelForHandle={[`Lowest ${label}`, `Highest ${label}`]}
                    ariaValueTextFormatterForHandle={place => format(valueAt(range, place))}
                />
            </div>
            <div className="mt-1 flex justify-between gap-2 text-xs tabular-nums text-muted-foreground"><span>{format(low)}</span><span>{format(high)}</span></div>
        </div>
    );
};
