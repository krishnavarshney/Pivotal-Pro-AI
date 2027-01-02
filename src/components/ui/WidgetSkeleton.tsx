import { Skeleton } from './Skeleton';
import { FC } from 'react';

export const WidgetSkeleton: FC = () => (
    <div role="status" aria-label="Loading" className="w-full h-full p-3">
        <Skeleton className="h-full w-full rounded-lg" />
    </div>
);
