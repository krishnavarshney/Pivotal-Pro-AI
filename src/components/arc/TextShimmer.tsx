import { FC } from 'react';
import { cn } from '../ui/utils';
import './arc.css';

/** After Arc's text shimmer, MIT, see LICENSE. Light runs over a short line while something is being done. */
export const TextShimmer: FC<{ children: string; className?: string }> = ({ children, className }) => (
    <span role="status" className={cn('text-shimmer text-sm font-medium', className)}>{children}</span>
);
