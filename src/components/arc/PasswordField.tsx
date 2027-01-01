import { FC, InputHTMLAttributes, useId, useState } from 'react';
import { Label } from '../ui/Label';
import { inputClasses } from '../ui/utils';
import './arc.css';
import styles from './PasswordField.module.css';

const LINE = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.75, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

/** One eye that a slash draws across, cutting the outline under it. */
const Eye: FC<{ isSlashed: boolean }> = ({ isSlashed }) => {
    const mask = useId().replace(/\W/g, '');
    return (
        <svg width={18} height={18} viewBox="0 0 24 24" {...LINE} aria-hidden="true">
            <mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24"><rect width="24" height="24" fill="white" stroke="none" /><path className={styles.drawn} data-on={isSlashed} pathLength={1} d="M3 3l18 18" stroke="black" strokeWidth={5} /></mask>
            <g mask={`url(#${mask})`}><path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" /><circle cx="12" cy="12" r="3" /></g>
            <path className={styles.drawn} data-on={isSlashed} pathLength={1} d="M3 3l18 18" />
        </svg>
    );
};

/** A password that can be shown. With `minLength` it also says how much is missing while typing. */
export const PasswordField: FC<Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'value'> & { id: string; value: string; label?: string }> = ({ minLength, label = 'Password', ...props }) => {
    const [isShown, setIsShown] = useState(false);
    const missing = Math.max(0, (minLength ?? 0) - props.value.length);
    const isMet = missing === 0;
    const rule = `${props.id}-rule`;
    return (
        <div className="arc">
            <Label htmlFor={props.id}>{label}</Label>
            <div className="relative mt-1.5">
                <input {...props} type={isShown ? 'text' : 'password'} minLength={minLength} autoCapitalize="off" autoCorrect="off" spellCheck={false} aria-describedby={minLength ? rule : undefined} className={`${inputClasses} h-12 pr-12`} />
                <button type="button" onClick={() => setIsShown(!isShown)} aria-label="Show password" aria-pressed={isShown} aria-controls={props.id} className="absolute inset-y-1 right-1 grid w-10 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground aria-pressed:text-foreground"><Eye isSlashed={isShown} /></button>
            </div>
            {minLength && (
                <p id={rule} className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
                    <span className={styles.mark} data-met={isMet} aria-hidden="true">
                        <span className={styles.markFill} />
                        <svg className={styles.tick} viewBox="0 0 16 16" {...LINE}><path className={styles.drawn} data-on={isMet} pathLength={1} d="M4.75 8.25 7 10.5l4.25-4.75" /></svg>
                    </span>
                    At least {minLength} characters
                    {props.value && !isMet && <span className="ml-auto tabular-nums">{missing} more</span>}
                </p>
            )}
        </div>
    );
};
