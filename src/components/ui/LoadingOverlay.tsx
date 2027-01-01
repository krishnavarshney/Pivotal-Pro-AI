import { FC } from 'react';
import { TextShimmer } from '../arc/TextShimmer';

export const LoadingOverlay: FC<{ message: string }> = ({ message }) => (
    <div className="fixed inset-0 z-[9999] flex flex-col items-center justify-center gap-4 bg-background">
        <TextShimmer className="text-base">{message}</TextShimmer>
    </div>
);
