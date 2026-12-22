import React, { FC, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { useDashboard } from '../../contexts/DashboardProvider';
import { inputClasses, cn } from '../ui/utils';

export const NlpFilterBar: FC = () => {
    const { handleNlpFilterQuery } = useDashboard();
    const [query, setQuery] = useState('');

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (query.trim()) {
            handleNlpFilterQuery(query.trim());
            setQuery('');
        }
    };

    return (
        <form onSubmit={handleSubmit} className="flex-1 max-w-lg relative group">
            <Sparkles size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors text-muted-foreground group-focus-within:text-primary" />
            <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter with AI... (e.g., 'show corporate segment in the east region')"
                className={cn(inputClasses, "pl-10 h-9 w-full")}
            />
        </form>
    );
};
