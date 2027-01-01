import { FC, useEffect, useRef, useState } from 'react';
import { ContextMenuItem } from '../../utils/types';
import { returnFocus } from '../../hooks/useLayer';
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from './DropdownMenu';

/** A menu at a point on the screen, for a right click. */
export const ContextMenu: FC<{ x: number, y: number, items: ContextMenuItem[], label: string, onClose: () => void }> = ({ x, y, items, label, onClose }) => {
    const [before] = useState(() => document.activeElement as HTMLElement | null);
    // Over a dialog it has to be modal, because a dialog stops everything outside it from scrolling
    const isOverDialog = Boolean(before?.closest('[role=dialog]'));
    const start = items.findIndex(item => !item.disabled && item.label !== '---');
    const first = useRef<HTMLDivElement>(null);
    // Opened from code, so Radix does not know whether the keyboard asked for it
    useEffect(() => {
        const timer = setTimeout(() => first.current?.focus({ preventScroll: true }));
        return () => clearTimeout(timer);
    }, []);
    return (
        <DropdownMenu open modal={isOverDialog} onOpenChange={open => { if (!open) onClose(); }}>
            <DropdownMenuTrigger asChild><span aria-label={label} className="pointer-events-none fixed" style={{ left: x, top: y }} /></DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="z-[1000] w-72 gap-0" onCloseAutoFocus={event => { event.preventDefault(); returnFocus(before, null); }}>
                {items.map((item, index) => {
                    if (item.label === '---') return <DropdownMenuSeparator key={index} />;
                    const props = { ref: index === start ? first : undefined, onSelect: item.onClick, disabled: item.disabled };
                    return item.isChecked === undefined
                        ? <DropdownMenuItem key={index} {...props}>{item.icon}{item.label}</DropdownMenuItem>
                        : <DropdownMenuCheckboxItem key={index} {...props} checked={item.isChecked}>{item.label}</DropdownMenuCheckboxItem>;
                })}
            </DropdownMenuContent>
        </DropdownMenu>
    );
};
