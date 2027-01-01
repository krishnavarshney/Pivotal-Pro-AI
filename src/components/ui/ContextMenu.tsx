import { FC, useEffect, useRef, useState } from 'react';
import { ContextMenuItem } from '../../utils/types';
import { returnFocus } from '../../hooks/useLayer';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from './DropdownMenu';

/** A menu at a point on the screen, for a right click. */
export const ContextMenu: FC<{ x: number, y: number, items: ContextMenuItem[], onClose: () => void }> = ({ x, y, items, onClose }) => {
    const [before] = useState(() => document.activeElement as HTMLElement | null);
    const first = useRef<HTMLDivElement>(null);
    // Opened from code, so Radix does not know whether the keyboard asked for it
    useEffect(() => {
        const timer = setTimeout(() => first.current?.focus({ preventScroll: true }));
        return () => clearTimeout(timer);
    }, []);
    return (
        <DropdownMenu open onOpenChange={open => { if (!open) onClose(); }}>
            <DropdownMenuTrigger asChild><span aria-hidden className="pointer-events-none fixed" style={{ left: x, top: y }} /></DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="z-[1000] w-72 max-h-[--radix-dropdown-menu-content-available-height] gap-0 overflow-y-auto" onCloseAutoFocus={event => { event.preventDefault(); returnFocus(before, null); }}>
                {items.map((item, index) => item.label === '---' ? <DropdownMenuSeparator key={index} /> : (
                    <DropdownMenuItem key={index} ref={index === 0 ? first : undefined} onSelect={item.onClick} disabled={item.disabled}>{item.icon}{item.label}</DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
};
