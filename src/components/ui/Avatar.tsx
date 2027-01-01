import { FC } from 'react';
import { Avatar as AvatarPrimitive } from 'radix-ui';
import { cn } from './utils';

/** The initials of somebody. Nobody can upload a picture here. */
export const Avatar: FC<{ initials: string; className?: string }> = ({ initials, className }) => (
    <AvatarPrimitive.Root className={cn('flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground', className)}>
        <AvatarPrimitive.Fallback>{initials}</AvatarPrimitive.Fallback>
    </AvatarPrimitive.Root>
);
