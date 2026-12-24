import { Component, ReactNode } from 'react';
import { Button } from '../ui/Button';

/** Keeps one broken screen or chart from taking the whole app down. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
    state = { error: null as Error | null };

    static getDerivedStateFromError(error: Error) {
        return { error };
    }

    render() {
        const { error } = this.state;
        if (!error) return this.props.children;
        // After a release the old files are gone, and only a reload finds the new ones
        const isOutdated = /dynamically imported module|Importing a module script/i.test(error.message);
        return (
            <div role="alert" className="h-full flex flex-col items-center justify-center gap-3 p-4 text-center">
                <p className="font-medium">{isOutdated ? 'A new version is available.' : 'This part ran into a problem.'}</p>
                {!isOutdated && <p className="text-sm text-muted-foreground max-w-md break-words">{error.message}</p>}
                <Button variant="outline" size="sm" onClick={() => (isOutdated ? window.location.reload() : this.setState({ error: null }))}>{isOutdated ? 'Reload' : 'Try again'}</Button>
            </div>
        );
    }
}
