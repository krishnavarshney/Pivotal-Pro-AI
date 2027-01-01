import { FC, ReactNode, useState } from 'react';
import { Info } from 'lucide-react';
import { Popover } from './Popover';

/** What one part of a form is for, beside its name. `about` is that name. */
export const HelpIcon: FC<{ about: string; helpText: ReactNode }> = ({ about, helpText }) => {
    const [isOpen, setIsOpen] = useState(false);
    return (
        <Popover
            isOpen={isOpen}
            onClose={() => setIsOpen(false)}
            trigger={
                <button type="button" onClick={() => setIsOpen(!isOpen)} className="-m-2 rounded-full p-2 text-muted-foreground hover:text-foreground" aria-label={`About ${about}`}>
                    <Info size={14} />
                </button>
            }
            contentClassName="w-64 p-3 text-sm"
            placement="bottom"
            align="start"
        >
            {helpText}
        </Popover>
    );
};
