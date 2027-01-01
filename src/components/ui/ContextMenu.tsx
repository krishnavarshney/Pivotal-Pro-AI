import { useState, useEffect, useRef, useLayoutEffect, CSSProperties, FC, KeyboardEvent as ReactKeyboardEvent } from 'react';
import ReactDOM from 'react-dom';
import { motion } from 'motion/react';
import { ContextMenuItem } from '../../utils/types';
import { useEscape } from '../../hooks/useLayer';

export const ContextMenu: FC<{ x: number, y: number, items: ContextMenuItem[], onClose: () => void }> = ({ x, y, items, onClose }) => {
    const menuRef = useRef<HTMLDivElement>(null);
    const [style, setStyle] = useState<CSSProperties>({});
    const MotionDiv = motion.div as any;
    useEscape(true, onClose);

    const enabled = () => Array.from(menuRef.current!.querySelectorAll<HTMLButtonElement>('button:enabled'));
    const isPlaced = style.top !== undefined;
    useEffect(() => { if (isPlaced) enabled()[0]?.focus({ preventScroll: true }); }, [isPlaced]);
    useLayoutEffect(() => {
        const before = document.activeElement as HTMLElement | null;
        const menu = menuRef.current;
        // Before a dialog that was opened from here remembers where the focus was
        return () => { if (menu?.contains(document.activeElement) && before?.isConnected) before.focus({ preventScroll: true }); };
    }, []);
    const handleKeyDown = (event: ReactKeyboardEvent) => {
        if (event.key === 'Tab') return onClose();
        const items = enabled();
        const index = items.indexOf(document.activeElement as HTMLButtonElement);
        const target = { ArrowDown: index + 1, ArrowUp: index - 1 + items.length, Home: 0, End: items.length - 1 }[event.key];
        if (target === undefined) return;
        event.preventDefault();
        items[target % items.length]?.focus();
    };
    
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
                onClose();
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, [onClose]);

    useLayoutEffect(() => {
        if (menuRef.current) {
            const menuWidth = menuRef.current.offsetWidth;
            const menuHeight = menuRef.current.offsetHeight;
            const newStyle: CSSProperties = { top: y, left: x };
            if (x + menuWidth > window.innerWidth) {
                newStyle.left = Math.max(8, x - menuWidth);
            }
            if (y + menuHeight > window.innerHeight) {
                newStyle.top = Math.max(8, y - menuHeight);
            }
            setStyle(newStyle);
        }
    }, [x, y]);
    
    return ReactDOM.createPortal(
        <MotionDiv
            ref={menuRef}
            role="menu"
            onKeyDown={handleKeyDown}
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 300, damping: 30 }}
            style={{ ...style, position: 'fixed', zIndex: 1000 }}
            className="w-72 max-h-[calc(100dvh-1rem)] overflow-y-auto bg-popover text-popover-foreground rounded-lg shadow-lg border border-border p-1"
        >
            {items.map((item, index) => {
                 if (item.label === '---') {
                    return <div key={index} role="separator" className="h-px bg-border my-1" />;
                 }
                return (
                    <button
                        key={index}
                        role="menuitem"
                        tabIndex={-1}
                        onClick={() => { item.onClick(); onClose(); }}
                        disabled={item.disabled}
                        className="w-full flex items-center gap-2 px-2 py-1.5 no-hover:min-h-10 text-sm rounded-md text-left hover:bg-accent focus:bg-accent focus:outline-none disabled:opacity-50 disabled:pointer-events-none"
                    >
                        {item.icon}
                        {item.label}
                    </button>
                )
            })}
        </MotionDiv>,
        document.body
    );
};
