import { FC, ReactNode, useId } from 'react';
import { Switch as SwitchPrimitive } from 'radix-ui';
import { Label } from './Label';

/** A switch with its name before it, for what works at once. */
export const ToggleSwitch: FC<{ label: ReactNode; enabled: boolean; onChange: (enabled: boolean) => void; disabled?: boolean; }> = ({ label, enabled, onChange, disabled = false }) => {
    const id = useId();
    return (
        <div className="flex items-center justify-between gap-4">
            <Label htmlFor={id} className="cursor-pointer select-none">{label}</Label>
            <SwitchPrimitive.Root
                id={id} checked={enabled} onCheckedChange={onChange} disabled={disabled}
                className="peer relative inline-flex h-6 w-[42px] shrink-0 cursor-pointer items-center rounded-full border border-transparent bg-muted-foreground/70 p-[2px] transition-colors after:absolute after:-inset-2 after:content-[''] data-[state=checked]:border-primary data-[state=checked]:bg-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50"
            >
                <SwitchPrimitive.Thumb className="pointer-events-none block h-[18px] w-[18px] rounded-full bg-background transition-transform data-[state=checked]:translate-x-[18px] data-[state=checked]:bg-primary-foreground" />
            </SwitchPrimitive.Root>
        </div>
    );
};
