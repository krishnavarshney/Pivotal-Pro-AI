import { FC, ReactNode } from 'react';

/** One line of a list of things to start with. The list around it has the border and the lines between. */
export const Choice: FC<{ icon: ReactNode; title: string; description: string; isDisabled?: boolean; onClick: () => void }> = ({ icon, title, description, isDisabled, onClick }) => (
    <button onClick={onClick} disabled={isDisabled} className="w-full flex items-center gap-4 p-5 text-left enabled:hover:bg-accent focus-visible:bg-accent">
        <span className="flex-shrink-0 text-primary">{icon}</span>
        <span>
            <span className="block font-medium">{title}</span>
            <span className="block text-sm text-muted-foreground mt-0.5">{description}</span>
        </span>
    </button>
);

export const choiceListClasses = 'bg-card border border-border rounded-xl divide-y divide-border overflow-hidden';
