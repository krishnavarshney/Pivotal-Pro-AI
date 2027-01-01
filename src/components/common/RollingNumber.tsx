import { FC, useState } from 'react';

const isDigit = (char: string | undefined) => char !== undefined && /\d/.test(char);

/** The digits a wheel passes from one to the other, the short way in the direction of the change. */
const passed = (from: number, to: number, isRise: boolean): number[] => {
    const digits = [from];
    while (digits[digits.length - 1] !== to) digits.push((digits[digits.length - 1] + (isRise ? 1 : 9)) % 10);
    return digits;
};

/** After the idea of Arc's counter. A number whose digits turn when it changes, never when it first appears. Between two changes it is plain text, which is what an export finds. */
export const RollingNumber: FC<{ text: string; value: number | null }> = ({ text, value }) => {
    const [state, setState] = useState({ text, value, before: null as string | null, isRise: true });
    if (state.text !== text) setState({ text, value, before: state.text, isRise: (value ?? 0) >= (state.value ?? 0) });
    if (state.before === null || state.text !== text) return <>{text}</>;

    const chars = [...text];
    const before = [...state.before];
    return (
        <span key={`${state.before} ${text}`} className="rolling" onAnimationEnd={() => setState({ ...state, before: null })}>
            {chars.map((char, i) => {
                // Counted from the right, so that ones stay ones when 999 becomes 1,000
                const old = before[before.length - (chars.length - i)];
                if (!isDigit(char) || !isDigit(old) || old === char) return <span key={i}>{char}</span>;
                const digits = passed(Number(old), Number(char), state.isRise);
                return (
                    <span key={i} className="rolling-digit">
                        {char}
                        <span className={state.isRise ? 'rolling-up' : 'rolling-down'} style={{ '--steps': digits.length - 1 } as React.CSSProperties}>
                            {(state.isRise ? digits : [...digits].reverse()).map(digit => <span key={digit}>{digit}</span>)}
                        </span>
                    </span>
                );
            })}
        </span>
    );
};
