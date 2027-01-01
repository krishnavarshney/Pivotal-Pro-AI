import { ComponentProps, FC } from 'react';
import { cn } from './utils';

export const Card: FC<ComponentProps<'div'>> = ({ className, ...props }) => <div className={cn('rounded-xl border border-border bg-card text-card-foreground', className)} {...props} />;
