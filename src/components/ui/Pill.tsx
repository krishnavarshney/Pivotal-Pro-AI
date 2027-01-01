

import { useRef, useEffect, FC, MouseEvent, ReactNode } from 'react';
import { useDrag, useDrop, DragSourceMonitor } from 'react-dnd';
import { getEmptyImage } from 'react-dnd-html5-backend';
import { Hash, Type, Clock, X, Link } from 'lucide-react';
import { FieldType, Pill, ShelfPillDragItem, FieldDragItem, DND_ITEM_TYPE, WidgetState, RelationshipFieldDragItem } from '../../utils/types';
import { AGGREGATIONS } from '../../utils/dataProcessing/aggregation';
import { CALCULATIONS } from '../../utils/dataProcessing/calculations';
import { describeFilter } from '../../utils/describeFilter';
import { useDashboard } from '../../contexts/DashboardProvider';
import { Badge } from './Badge';
import { cn } from './utils';

export const FieldPillPreview: FC<{ item: FieldDragItem }> = ({ item }) => {
    return (
         <Badge variant={item.type === 'dimension' ? 'dimension' : item.type === 'measure' ? 'measure' : 'datetime'} className="shadow-lg text-sm px-3 py-1.5 rounded-lg">
            {item.type === FieldType.MEASURE ? <Hash size={14} className="flex-shrink-0 mr-1.5" /> : item.type === FieldType.DATETIME ? <Clock size={14} className="flex-shrink-0 mr-1.5" /> : <Type size={14} className="flex-shrink-0 mr-1.5" />}
            {item.simpleName}
        </Badge>
    );
};

export const ShelfPillPreview: FC<{ item: ShelfPillDragItem }> = ({ item }) => {
    const pill = item.pill;
    const getPillDisplay = () => {
        if (['values', 'values2', 'bubbleSize'].includes(item.shelfId as string)) {
            return AGGREGATIONS[pill.aggregation].label(pill.simpleName);
        }
        return pill.simpleName;
    };
    return (
        <Badge variant={pill.type === 'dimension' ? 'dimension' : pill.type === 'measure' ? 'measure' : 'datetime'} className="shadow-lg text-sm px-3 py-1.5 rounded-lg">
            {getPillDisplay()}
        </Badge>
    );
};

export const RelationshipFieldPreview: FC<{ item: RelationshipFieldDragItem }> = ({ item }) => {
    return (
         <Badge variant="secondary" className="shadow-lg text-sm px-3 py-1.5 rounded-lg">
            <Link size={14} className="mr-1.5" />
            {item.sourceName}.{item.fieldName}
        </Badge>
    );
};


export const ShelfPill: FC<{ 
    pill: Pill;
    index: number;
    shelfId: keyof WidgetState['shelves'] | 'globalFilters';
    onRemove: () => void; 
    onMovePill: (dragIndex: number, hoverIndex: number, sourceShelf: keyof WidgetState['shelves'] | 'globalFilters', targetShelf: keyof WidgetState['shelves'] | 'globalFilters') => void;
    onClick: (e: MouseEvent) => void;
    onContextMenu: (e: MouseEvent) => void;
    isNew?: boolean;
    icon?: ReactNode;
}> = ({ pill: savedPill, index, shelfId, onRemove, onMovePill, onClick, onContextMenu, isNew = false, icon }) => {
    const { getFieldLabel } = useDashboard();
    const pill = { ...savedPill, simpleName: getFieldLabel(savedPill) };
    const dragRef = useRef<HTMLDivElement>(null);
    const [{ isDragging }, drag, dragPreview] = useDrag({
        type: DND_ITEM_TYPE.SHELF_PILL,
        item: { pill: savedPill, index, shelfId } as ShelfPillDragItem,
        collect: (monitor: DragSourceMonitor) => ({ isDragging: monitor.isDragging() }),
    });
    
    useEffect(() => { dragPreview(getEmptyImage(), { captureDraggingState: true }); }, [dragPreview]);

    const [, drop] = useDrop({
        accept: DND_ITEM_TYPE.SHELF_PILL,
        hover(item: ShelfPillDragItem, monitor) {
            if (!dragRef.current) return;
            if (item.index === index && item.shelfId === shelfId) return;
            const hoverBoundingRect = dragRef.current.getBoundingClientRect();
            const hoverMiddleX = (hoverBoundingRect.right - hoverBoundingRect.left) / 2;
            const clientOffset = monitor.getClientOffset();
            if (!clientOffset) return;
            const hoverClientX = clientOffset.x - hoverBoundingRect.left;
            if (item.index < index && hoverClientX < hoverMiddleX) return;
            if (item.index > index && hoverClientX > hoverMiddleX) return;
            onMovePill(item.index, index, item.shelfId, shelfId);
            item.index = index;
            item.shelfId = shelfId;
        },
    });
    
    drag(drop(dragRef));

    const getPillDisplay = () => {
        if (['values', 'values2', 'bubbleSize'].includes(shelfId as string)) {
            const calculated = pill.calculation ? `: ${CALCULATIONS[pill.calculation].menu.toLowerCase()}` : '';
            return `${AGGREGATIONS[pill.aggregation].label(pill.simpleName)}${calculated}`;
        }
        if (shelfId === 'filters' || shelfId === 'globalFilters') {
            return `${pill.simpleName} ${describeFilter(pill)}`.trim();
        }
        return pill.simpleName;
    };

    return (
        <div ref={dragRef} onClick={onClick} onContextMenu={onContextMenu} className={cn(isNew && 'animate-highlight-pulse rounded-lg')}>
            <Badge variant={pill.type === 'dimension' ? 'dimension' : pill.type === 'measure' ? 'measure' : 'datetime'} className={cn("cursor-grab rounded-lg", isDragging ? 'opacity-30' : '')}>
                {icon}
                {/* Not a button element: some browsers do not start a drag from one */}
                <span
                    role="button" tabIndex={0} aria-haspopup="menu" className="truncate rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    onKeyDown={e => { 
                        if (e.key !== 'Enter' && e.key !== ' ') return;
                        e.preventDefault();
                        const { left, bottom } = e.currentTarget.getBoundingClientRect();
                        // With a position, because its menu opens where the click was
                        e.currentTarget.dispatchEvent(new window.MouseEvent('click', { bubbles: true, clientX: left, clientY: bottom + 4 }));
                    }}
                >{getPillDisplay()}</span>
                <button onClick={(e) => { e.stopPropagation(); onRemove(); }} aria-label={`Remove ${pill.simpleName}`} className="ml-1.5 rounded-full hover:bg-black/20 p-1">
                    <X size={12} />
                </button>
            </Badge>
        </div>
    );
};