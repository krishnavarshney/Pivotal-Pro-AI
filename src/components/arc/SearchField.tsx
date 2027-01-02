import { FC, useRef } from 'react';
import { Search, X } from 'lucide-react';
import { cn } from '../ui/utils';
import { Input } from '../ui/Input';

/** From Arc's search field, MIT, see LICENSE. The button to clear has its place from the start, so nothing moves when it appears. */
export const SearchField: FC<{ value: string; onChange: (value: string) => void; placeholder: string; label?: string; className?: string }> = ({ value, onChange, placeholder, label = placeholder.replace(/\.+$/, ''), className }) => {
    const input = useRef<HTMLInputElement>(null);
    return (
        <div className={cn('group relative', className)}>
            <Search aria-hidden size={16} className={cn('pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 transition-colors group-focus-within:text-foreground', value ? 'text-foreground' : 'text-muted-foreground')} />
            <Input ref={input} type="search" aria-label={label} placeholder={placeholder} value={value} onChange={event => onChange(event.target.value)} className="h-9 no-hover:h-10 px-9 [&::-webkit-search-cancel-button]:hidden" />
            <button
                type="button" aria-label="Clear search" onClick={() => { onChange(''); input.current!.focus(); }}
                className={cn('absolute right-1 top-1/2 flex h-7 w-7 no-hover:h-9 no-hover:w-9 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-opacity hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', !value && 'invisible opacity-0')}
            >
                <X aria-hidden size={14} />
            </button>
        </div>
    );
};
