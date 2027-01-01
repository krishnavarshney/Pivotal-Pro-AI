import { KeyboardEvent, ReactNode, useId, useState } from 'react';
import { motion } from 'motion/react';
import { cn } from '../ui/utils';
import { Tooltip } from '../ui/Tooltip';

interface Segment<T extends string> {
    value: T;
    label: string;
    icon?: ReactNode;
    /** Show only the icon. The label is then its name and its tooltip. */
    isIconOnly?: boolean;
    count?: number;
}

interface Props<T extends string> {
    label: string;
    options: readonly Segment<T>[];
    value: T;
    onChange: (value: T) => void;
    /** Fill the row and give each option the same share. */
    isWide?: boolean;
    className?: string;
}

/** From Arc's segmented control, MIT, see LICENSE. A choice of two to five with a mark that slides to the chosen one. */
export const SegmentedControl = <T extends string>({ label, options, value, onChange, isWide, className }: Props<T>) => {
    const id = useId();
    const [isByKey, setIsByKey] = useState(false);
    const chosen = Math.max(0, options.findIndex(option => option.value === value));

    // One stop for the Tab key, arrows inside. Like a row of radio buttons.
    const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
        const last = options.length - 1;
        const next = { ArrowRight: chosen === last ? 0 : chosen + 1, ArrowLeft: chosen === 0 ? last : chosen - 1, Home: 0, End: last }[event.key];
        if (next === undefined) return;
        event.preventDefault();
        setIsByKey(true);
        onChange(options[next].value);
        event.currentTarget.closest('[role=group]')!.querySelectorAll('button')[next].focus();
    };

    return (
        <div role="group" aria-label={label} className={cn('inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-lg bg-secondary p-1', isWide && 'flex w-full', className)}>
            {options.map(({ value: option, label: name, icon, isIconOnly, count }, index) => {
                const isChosen = option === value;
                const button = (
                    <button
                        type="button" aria-pressed={isChosen} aria-label={isIconOnly ? name : undefined} tabIndex={index === chosen ? 0 : -1}
                        onKeyDown={onKeyDown}
                        onClick={event => { event.stopPropagation(); setIsByKey(event.detail === 0); onChange(option); }}
                        className={cn(
                            'relative isolate flex flex-shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                            isIconOnly ? 'h-7 w-7' : 'min-h-8 px-3 py-1.5 [@media(pointer:coarse)]:min-h-10', isWide && 'w-full flex-1',
                            isChosen ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
                        )}
                    >
                        {isChosen && <motion.span layoutId={id} layoutDependency={value} aria-hidden transition={isByKey ? { duration: 0 } : { type: 'spring', visualDuration: 0.24, bounce: 0 }} className="absolute inset-0 -z-10 rounded-md border border-primary bg-card" />}
                        {icon}{!isIconOnly && name}{count !== undefined && <span className="tabular-nums">{count}</span>}
                    </button>
                );
                return isIconOnly ? <Tooltip key={option} content={name}>{button}</Tooltip> : <div key={option} className={cn('flex', isWide && 'flex-1')}>{button}</div>;
            })}
        </div>
    );
};
