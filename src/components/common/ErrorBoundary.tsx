import { Component, ReactNode } from 'react';
import { Button } from '../ui/Button';
import { Dialog, DialogContent, DialogOverlay } from '../ui/Dialog';

/** Keeps one broken screen, chart or dialog from taking the whole app down. With onClose it is a dialog, and says so in one. */
export class ErrorBoundary extends Component<{ children: ReactNode; onClose?: () => void }, { error: Error | null }> {
    state = { error: null as Error | null };

    static getDerivedStateFromError(error: Error) {
        return { error };
    }

    render() {
        const { error } = this.state;
        if (!error) return this.props.children;
        // After a release the old files are gone, and only a reload finds the new ones
        const isOutdated = /dynamically imported module|Importing a module script/i.test(error.message);
        const message = (
            <div role="alert" className="h-full flex flex-col items-center justify-center gap-3 p-4 text-center">
                <p className="font-medium">{isOutdated ? 'A new version is available.' : 'This part ran into a problem.'}</p>
                {!isOutdated && <p className="text-sm text-muted-foreground max-w-md break-words">{error.message}</p>}
                <div className="flex gap-2">
                    {this.props.onClose && <Button variant="ghost" size="sm" onClick={this.props.onClose}>Close</Button>}
                    <Button variant="outline" size="sm" onClick={() => (isOutdated ? window.location.reload() : this.setState({ error: null }))}>{isOutdated ? 'Reload' : 'Try again'}</Button>
                </div>
            </div>
        );
        const { onClose } = this.props;
        return onClose ? <Dialog open onOpenChange={onClose}><DialogOverlay /><DialogContent label="Problem" hideCloseButton className="p-6">{message}</DialogContent></Dialog> : message;
    }
}
