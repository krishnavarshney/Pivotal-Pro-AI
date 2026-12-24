import { FC } from 'react';

export const LoadingOverlay: FC<{ message: string }> = ({ message }) => (
    <div role="status" className="fixed inset-0 z-[9999] flex flex-col items-center justify-center gap-4 bg-background">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary" />
        <p className="text-muted-foreground">{message}</p>
    </div>
);
