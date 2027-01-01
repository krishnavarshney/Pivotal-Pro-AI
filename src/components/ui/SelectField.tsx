import { useId, useRef, useState } from 'react';
import { Command as CommandPrimitive } from 'cmdk';
import { Popover as PopoverPrimitive } from 'radix-ui';
import { Check, ChevronDown, Search } from 'lucide-react';
import { useRadixLayer } from '../../hooks/useLayer';
import { useIsInDialog } from './Dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './Select';
import { cn, inputClasses, popupMotion } from './utils';

type Value = string | number;
/** Value, text, and whether it cannot be chosen now. */
export type Option<T extends Value> = readonly [value: T, text: string, isDisabled?: boolean];

interface Props<T extends Value> {
    value: T;
    options: readonly Option<T>[];
    onChange: (value: T) => void;
    /** Shown while the value is none of the options. */
    placeholder?: string;
    id?: string;
    className?: string;
    disabled?: boolean;
    'aria-label'?: string;
    'aria-describedby'?: string;
}

// More than this is quicker to search than to read
const SEARCH_FROM = 12;
// A column can have thousands of values, and nobody scrolls through those
const SHOWN = 200;

/** One choice from a list. Short lists open as a menu, long ones with a search field. */
export const SelectField = <T extends Value>(props: Props<T>) => (props.options.length > SEARCH_FROM ? <Combobox {...props} /> : <ShortSelect {...props} />);

// Goes by position: Radix takes only text, and no empty text
const ShortSelect = <T extends Value>({ value, options, onChange, placeholder, className, disabled, ...field }: Props<T>) => {
    const index = options.findIndex(([option]) => option === value);
    return (
        <Select value={index < 0 ? '' : String(index)} onValueChange={next => { if (next) onChange(options[Number(next)][0]); }} disabled={disabled}>
            <SelectTrigger type="button" className={className} {...field}><SelectValue placeholder={placeholder} /></SelectTrigger>
            <SelectContent>
                {options.map(([option, text, isDisabled], i) => <SelectItem key={option} value={String(i)} disabled={isDisabled}>{text}</SelectItem>)}
            </SelectContent>
        </Select>
    );
};

const Combobox = <T extends Value>({ value, options, onChange, placeholder, className, disabled, ...field }: Props<T>) => {
    const [isOpen, setIsOpen] = useState(false);
    const [query, setQuery] = useState('');
    const content = useRef<HTMLDivElement>(null);
    const listId = useId();
    const isInDialog = useIsInDialog();
    useRadixLayer(isOpen);
    const words = query.trim().toLowerCase();
    const found = isOpen ? options.filter(([, text]) => text.toLowerCase().includes(words)) : [];
    const chosen = options.find(([option]) => option === value);

    return (
        <PopoverPrimitive.Root open={isOpen} onOpenChange={open => { setIsOpen(open); setQuery(''); }} modal={isInDialog}>
            <PopoverPrimitive.Trigger
                type="button" role="combobox" aria-controls={listId} disabled={disabled} {...field}
                className={cn(inputClasses, 'items-center justify-between gap-2 text-left', className)}
            >
                <span className={cn('min-w-0 truncate', !chosen && 'text-muted-foreground')}>{chosen?.[1] ?? placeholder}</span>
                <ChevronDown aria-hidden className="h-4 w-4 flex-shrink-0 text-muted-foreground" />
            </PopoverPrimitive.Trigger>
            <PopoverPrimitive.Portal>
                <PopoverPrimitive.Content
                    ref={content} align="start" sideOffset={4} collisionPadding={8} tabIndex={-1}
                    // On a touch screen the keyboard would cover the list
                    onOpenAutoFocus={event => { if (window.matchMedia('(hover: none)').matches) { event.preventDefault(); content.current?.focus(); } }}
                    className={cn('z-50 w-[max(var(--radix-popover-trigger-width),14rem)] max-w-[calc(100vw-1rem)] rounded-lg border border-border bg-popover text-popover-foreground shadow-md outline-none origin-[--radix-popover-content-transform-origin]', popupMotion)}
                >
                    <CommandPrimitive shouldFilter={false} defaultValue={chosen && String(options.indexOf(chosen))} className="flex max-h-[min(22rem,var(--radix-popover-content-available-height))] flex-col">
                        <div className="flex items-center gap-2 border-b border-border px-3">
                            <Search aria-hidden size={16} className="flex-shrink-0 text-muted-foreground" />
                            <CommandPrimitive.Input value={query} onValueChange={setQuery} placeholder="Search" aria-label="Search the list" className="h-10 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
                        </div>
                        <CommandPrimitive.List id={listId} className="overflow-y-auto p-1">
                            <CommandPrimitive.Empty className="px-2 py-4 text-center text-sm text-muted-foreground">Nothing found</CommandPrimitive.Empty>
                            {found.slice(0, SHOWN).map(option => (
                                <CommandPrimitive.Item
                                    key={option[0]} value={String(options.indexOf(option))} disabled={option[2]}
                                    onSelect={() => { onChange(option[0]); setIsOpen(false); setQuery(''); }}
                                    className="relative flex cursor-default select-none items-center rounded-sm py-1.5 pl-8 pr-2 text-sm outline-none no-hover:min-h-10 data-[disabled=true]:pointer-events-none data-[selected=true]:bg-accent data-[disabled=true]:opacity-50"
                                >
                                    {option === chosen && <Check aria-hidden className="absolute left-2 h-4 w-4" />}
                                    <span className="min-w-0 break-words">{option[1]}</span>
                                </CommandPrimitive.Item>
                            ))}
                            {found.length > SHOWN && <p className="px-2 py-2 text-xs text-muted-foreground">{(found.length - SHOWN).toLocaleString()} more. Search to find them.</p>}
                        </CommandPrimitive.List>
                    </CommandPrimitive>
                </PopoverPrimitive.Content>
            </PopoverPrimitive.Portal>
        </PopoverPrimitive.Root>
    );
};
