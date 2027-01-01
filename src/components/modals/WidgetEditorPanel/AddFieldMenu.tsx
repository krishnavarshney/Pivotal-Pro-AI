import { FC, ReactElement, useRef } from 'react';
import { Field } from '../../../utils/types';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../../ui/DropdownMenu';
import { FieldTypeIcon } from '../../ui/FieldTypeIcon';

/** What dragging a field to a place does, for the keyboard and for touch screens. */
export const AddFieldMenu: FC<{ fields: Field[]; onPick: (field: Field) => void; children: ReactElement }> = ({ fields, onPick, children }) => {
    const picked = useRef<Field | null>(null);
    return (
    <DropdownMenu>
        <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
        <DropdownMenuContent
            align="start"
            // The button keeps an id of its own, which Radix does not know
            aria-labelledby={(children.props as { id?: string }).id}
            // The menu gives the focus back a moment after it closes, and would take it from a dialog that opens before that
            onCloseAutoFocus={() => setTimeout(() => { if (picked.current) onPick(picked.current); picked.current = null; })}
            className="max-h-[min(20rem,var(--radix-dropdown-menu-content-available-height))] w-64 overflow-y-auto">
            {fields.length === 0 && <p className="px-2 py-1.5 text-sm text-muted-foreground">No field fits here.</p>}
            {fields.map(field => (
                <DropdownMenuItem key={field.name} onSelect={() => { picked.current = field; }} className="gap-2">
                    <FieldTypeIcon type={field.type} size={14} /><span className="truncate">{field.simpleName}</span>
                </DropdownMenuItem>
            ))}
        </DropdownMenuContent>
    </DropdownMenu>
    );
};
