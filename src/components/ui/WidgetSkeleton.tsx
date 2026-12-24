import { FC } from 'react';

export const WidgetSkeleton: FC = () => (
    <div role="status" aria-label="Loading" className="w-full h-full p-3">
        <div className="w-full h-full rounded-lg bg-muted animate-pulse" />
    </div>
);
