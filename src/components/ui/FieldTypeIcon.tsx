import { FC } from 'react';
import { Clock, Hash, Type } from 'lucide-react';
import { FieldType } from '../../utils/types';
import { cn } from './utils';

/** The shape says what kind of field it is, the colour repeats it. */
export const FieldTypeIcon: FC<{ type: FieldType; size?: number; className?: string }> = ({ type, size = 16, className }) => {
    if (type === FieldType.MEASURE) return <Hash size={size} aria-hidden className={cn('flex-shrink-0 text-sky-700 dark:text-sky-400', className)} />;
    if (type === FieldType.DATETIME) return <Clock size={size} aria-hidden className={cn('flex-shrink-0 text-amber-700 dark:text-amber-400', className)} />;
    return <Type size={size} aria-hidden className={cn('flex-shrink-0 text-muted-foreground', className)} />;
};
