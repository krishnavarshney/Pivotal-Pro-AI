import { useState, useEffect, useRef, FC, ChangeEvent } from 'react';
import { Check } from 'lucide-react';
import { textOn } from '../../utils/theme';
import { Input } from './Input';

export const ColorPicker: FC<{ label: string; color?: string; onChange: (color: string) => void; }> = ({ label, color, onChange }) => {
    const colors = ['#ffffff', '#0f172a', '#e2e8f0', '#334155', '#ef4444', '#f97316', '#eab308', '#22c55e', '#0ea5e9', '#6366f1', '#a855f7', '#ec4899'];
    const [inputValue, setInputValue] = useState(color || '');
    const colorInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        setInputValue(color || '');
    }, [color]);

    const handleSwatchClick = (c: string) => {
        setInputValue(c);
        onChange(c);
    };

    const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
        const newColor = e.target.value;
        setInputValue(newColor);
        if (/^#([0-9A-F]{3}){1,2}$/i.test(newColor) || /^#([0-9A-F]{6,8})$/i.test(newColor)) {
            onChange(newColor);
        }
    };

    const handleNativePickerChange = (e: ChangeEvent<HTMLInputElement>) => {
        const newColor = e.target.value;
        setInputValue(newColor);
        onChange(newColor);
    };
    
    return (
        <div role="group" aria-label={label} className="flex items-center flex-wrap gap-4">
            <div className="grid grid-cols-6 gap-2">
                {colors.map(c => (
                    <button
                        key={c}
                        type="button"
                        onClick={() => handleSwatchClick(c)}
                        className="w-6 h-6 no-hover:h-10 no-hover:w-10 rounded-full border border-border flex items-center justify-center"
                        style={{ backgroundColor: c }}
                        title={c}
                    >
                        {color === c && <Check size={14} className={textOn(c) === '#000000' ? 'text-black' : 'text-white'} />}
                    </button>
                ))}
            </div>
             <div className="flex items-center gap-2">
                <div className="relative w-6 h-6 no-hover:h-10 no-hover:w-10">
                    <div 
                        className="w-full h-full rounded-full border border-border cursor-pointer" 
                        style={{ backgroundColor: color || 'transparent' }}
                        onClick={() => colorInputRef.current?.click()}
                    ></div>
                    <input
                        ref={colorInputRef}
                        type="color"
                        aria-label={`${label}, any color`}
                        value={color || '#000000'}
                        onChange={handleNativePickerChange}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    />
                </div>
                <Input
                    type="text"
                    aria-label={`${label} as a code`}
                    value={inputValue}
                    onChange={handleInputChange}
                    className="w-24 p-1 text-sm h-8"
                    placeholder="#RRGGBB"
                />
            </div>
        </div>
    );
};