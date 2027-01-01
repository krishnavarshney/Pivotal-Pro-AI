import { FC } from 'react';
import { LoaderCircle } from 'lucide-react';
import { cn } from './utils';

/** Beside the words that say what is going on, so a screen reader leaves it out. */
export const Spinner: FC<{ className?: string }> = ({ className }) => <LoaderCircle aria-hidden className={cn('h-4 w-4 animate-spin', className)} />;
