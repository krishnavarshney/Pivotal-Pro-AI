import { FC } from 'react';
import { Progress as ProgressPrimitive } from 'radix-ui';

export const Progress: FC<{ value: number; label: string }> = ({ value, label }) => (
    <ProgressPrimitive.Root value={value} aria-label={label} className="h-2 overflow-hidden rounded-full bg-secondary">
        <ProgressPrimitive.Indicator className="h-full rounded-full bg-primary-mark transition-[width] duration-300" style={{ width: `${value}%` }} />
    </ProgressPrimitive.Root>
);
