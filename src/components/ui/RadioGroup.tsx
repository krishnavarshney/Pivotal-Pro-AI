import { ComponentProps, FC } from 'react';
import { RadioGroup as RadioGroupPrimitive } from 'radix-ui';
import { cn } from './utils';

export const RadioGroup: FC<ComponentProps<typeof RadioGroupPrimitive.Root>> = ({ className, ...props }) => <RadioGroupPrimitive.Root className={cn('grid gap-2', className)} {...props} />;

export const RadioGroupItem: FC<ComponentProps<typeof RadioGroupPrimitive.Item>> = ({ className, ...props }) => (
    <RadioGroupPrimitive.Item
        className={cn('grid h-[18px] w-[18px] flex-shrink-0 place-items-center rounded-full border border-muted-foreground bg-background transition-colors hover:border-foreground data-[state=checked]:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50', className)}
        {...props}
    >
        <RadioGroupPrimitive.Indicator className="h-2.5 w-2.5 rounded-full bg-primary-mark" />
    </RadioGroupPrimitive.Item>
);
