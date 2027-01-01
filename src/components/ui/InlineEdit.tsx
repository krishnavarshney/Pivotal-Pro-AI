import React, { useState, useEffect, useRef, KeyboardEvent } from 'react';
import { Check, X } from 'lucide-react';
import { cn } from './utils';
import { Input } from './Input';

interface InlineEditProps {
    value: string;
    label: string;
    onSave: (newValue: string) => void;
    onCancel: () => void;
    className?: string;
    inputClassName?: string;
    placeholder?: string;
    autoFocus?: boolean;
}

export const InlineEdit: React.FC<InlineEditProps> = ({
    value: initialValue,
    label,
    onSave,
    onCancel,
    className,
    inputClassName,
    placeholder,
    autoFocus = true
}) => {
    const [value, setValue] = useState(initialValue);
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (autoFocus && inputRef.current) {
            inputRef.current.focus();
            inputRef.current.select();
        }
    }, [autoFocus]);

    const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            handleSave();
        } else if (e.key === 'Escape') {
            e.preventDefault();
            onCancel();
        }
    };

    const handleSave = () => {
        if (value.trim() !== initialValue) {
            onSave(value.trim());
        } else {
            onCancel();
        }
    };

    return (
        <div className={cn("flex items-center gap-1 w-full", className)}>
            <Input
                ref={inputRef}
                type="text"
                aria-label={label}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                onKeyDown={handleKeyDown}
                onBlur={handleSave}
                className={cn("h-7 py-1 px-2 text-sm w-full", inputClassName)}
                placeholder={placeholder}
            />
            <button
                type="button"
                // Keeps the focus in the field. Leaving it saves, so Cancel saved too.
                onMouseDown={e => e.preventDefault()}
                onClick={(e) => { e.stopPropagation(); handleSave(); }}
                className="p-1 rounded hover:bg-green-500/10 text-green-500 hover:text-green-600 transition-colors"
                aria-label="Save"
            >
                <Check size={14} />
            </button>
            <button
                type="button"
                // Keeps the focus in the field. Leaving it saves, so Cancel saved too.
                onMouseDown={e => e.preventDefault()}
                onClick={(e) => { e.stopPropagation(); onCancel(); }}
                className="p-1 rounded hover:bg-red-500/10 text-red-500 hover:text-red-600 transition-colors"
                aria-label="Cancel"
            >
                <X size={14} />
            </button>
        </div>
    );
};
