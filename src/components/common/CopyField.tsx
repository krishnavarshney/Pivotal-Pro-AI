import { FC, useId, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { Button } from '../ui/Button';
import { Label } from '../ui/Label';
import { inputClasses } from '../ui/utils';

/** A text to take along, such as a link. It can also be selected by hand, where the browser does not let a page copy. */
export const CopyField: FC<{ label: string; value: string }> = ({ label, value }) => {
    const id = useId();
    const [answer, setAnswer] = useState('');
    const copy = () => navigator.clipboard.writeText(value).then(() => setAnswer('Copied'), () => {
        document.querySelector<HTMLInputElement>(`#${CSS.escape(id)}`)?.select();
        setAnswer('Press Ctrl+C');
    });
    return (
        <div>
            <Label htmlFor={id}>{label}</Label>
            <div className="mt-1 flex gap-2">
                <input id={id} readOnly value={value} onFocus={e => e.target.select()} className={`${inputClasses} min-w-0 flex-1`} />
                <Button type="button" onClick={copy}>{answer === 'Copied' ? <Check size={16} aria-hidden className="mr-1.5" /> : <Copy size={16} aria-hidden className="mr-1.5" />}<span aria-live="polite">{answer || 'Copy'}</span></Button>
            </div>
        </div>
    );
};
