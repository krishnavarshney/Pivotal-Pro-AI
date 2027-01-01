import { ComponentProps, FC } from 'react';
import { Checkbox as CheckboxPrimitive } from 'radix-ui';
import { Check } from 'lucide-react';
import { cn } from './utils';

export const Checkbox: FC<Omit<ComponentProps<typeof CheckboxPrimitive.Root>, 'onCheckedChange'> & { onCheckedChange?: (checked: boolean) => void }> = ({ className, onCheckedChange, ...props }) => (
    <CheckboxPrimitive.Root
        type="button" onCheckedChange={checked => onCheckedChange?.(checked === true)}
        className={cn('grid h-[18px] w-[18px] flex-shrink-0 place-items-center rounded-[5px] border border-muted-foreground bg-background text-primary-foreground transition-colors hover:border-foreground data-[state=checked]:border-primary data-[state=checked]:bg-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50', className)}
        {...props}
    >
        <CheckboxPrimitive.Indicator className="data-[state=checked]:animate-in data-[state=checked]:zoom-in-50"><Check aria-hidden className="h-3.5 w-3.5" strokeWidth={3} /></CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
);
