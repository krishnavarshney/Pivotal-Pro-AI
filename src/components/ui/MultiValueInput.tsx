import { useState, useMemo, FC } from 'react';
import { formatValue } from '../../utils/dataProcessing/formatting';
import { SearchField } from '../arc/SearchField';
import { Checkbox } from './Checkbox';

export const MultiValueInput: FC<{
    options: any[];
    selectedValues: any[];
    onChange: (newValues: any[]) => void;
}> = ({ options, selectedValues, onChange }) => {
    const [searchTerm, setSearchTerm] = useState('');
    
    const filteredOptions = useMemo(() => {
        if (!searchTerm) return options;
        return options.filter(opt => String(opt).toLowerCase().includes(searchTerm.toLowerCase()));
    }, [options, searchTerm]);

    const toggleValue = (value: any) => {
        const newValuesSet = new Set(selectedValues);
        if (newValuesSet.has(value)) {
            newValuesSet.delete(value);
        } else {
            newValuesSet.add(value);
        }
        onChange(Array.from(newValuesSet));
    };

    return (
        <div className="border border-input rounded-lg flex flex-col bg-background">
            <div className="p-2 border-b border-input">
                <SearchField placeholder="Search values..." value={searchTerm} onChange={setSearchTerm} />
            </div>
            <div className="max-h-60 overflow-y-auto p-2">
                {filteredOptions.map(option => (
                    <label key={option} className="flex items-center gap-3 p-2 rounded-md no-hover:min-h-10 hover:bg-accent cursor-pointer">
                        <Checkbox checked={selectedValues.includes(option)} onCheckedChange={() => toggleValue(option)} />
                        <span className="text-sm">{formatValue(option)}</span>
                    </label>
                ))}
            </div>
            <div className="p-2 border-t border-input text-xs text-muted-foreground">
                {selectedValues.length} of {options.length} selected.
            </div>
        </div>
    );
};
