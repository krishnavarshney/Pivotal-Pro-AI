import { ReactNode, useId } from 'react';
import { motion } from 'motion/react';
import { ToggleGroup as ToggleGroupPrimitive } from 'radix-ui';
import { cn } from './utils';
import { Tooltip } from './Tooltip';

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

/** A toggle group with one choice of two to five, and a mark that slides to the chosen one. */
export const SegmentedControl = <T extends string>({ label, options, value, onChange, isWide, className }: Props<T>) => {
    const id = useId();
    return (
        // A press on the chosen one would leave nothing chosen
        <ToggleGroupPrimitive.Root
            type="single" aria-label={label} value={value} onValueChange={next => { if (next) onChange(next as T); }}
            className={cn('inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-lg bg-secondary p-1', isWide && 'flex w-full', className)}
        >
            {options.map(({ value: option, label: name, icon, isIconOnly, count }) => {
                const isChosen = option === value;
                const item = (
                    <ToggleGroupPrimitive.Item
                        key={option} value={option} aria-label={isIconOnly ? name : undefined} onClick={event => event.stopPropagation()}
                        className={cn(
                            'relative isolate flex flex-shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md text-sm font-medium text-muted-foreground transition-colors hover:text-foreground aria-checked:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                            isIconOnly ? 'h-7 w-7' : 'min-h-8 px-3 py-1.5 no-hover:min-h-10', isWide && 'flex-1',
                        )}
                    >
                        {isChosen && <motion.span layoutId={id} layoutDependency={value} aria-hidden transition={{ type: 'spring', visualDuration: 0.24, bounce: 0 }} className="absolute inset-0 -z-10 rounded-md border border-primary bg-card" />}
                        {icon}{!isIconOnly && name}{count !== undefined && <span className="tabular-nums">{count}</span>}
                    </ToggleGroupPrimitive.Item>
                );
                return isIconOnly ? <Tooltip key={option} content={name}>{item}</Tooltip> : item;
            })}
        </ToggleGroupPrimitive.Root>
    );
};
