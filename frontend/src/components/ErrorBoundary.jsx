import React from 'react';
import { Button } from '@/components/ui/button';

/** Catches render errors anywhere in the app and shows a recovery screen. */
export class ErrorBoundary extends React.Component {
    state = { hasError: false };

    static getDerivedStateFromError() {
        return { hasError: true };
    }

    componentDidCatch(error, errorInfo) {
        console.error('Error caught by boundary:', error, errorInfo);
    }

    render() {
        if (!this.state.hasError) return this.props.children;

        return (
            <div className="flex min-h-dvh items-center justify-center bg-background p-6 font-sans" role="alert">
                <div className="text-center max-w-md">
                    <h1 className="mb-3 font-display text-3xl font-light tracking-[-0.04em] text-gray-900">Something went wrong</h1>
                    <p className="mb-7 font-light leading-relaxed text-gray-600">
                        An unexpected error occurred. Try refreshing the page, or go back to the homepage.
                    </p>
                    <div className="flex gap-3 justify-center">
                        <Button onClick={() => window.location.reload()} variant="outline">Refresh Page</Button>
                        <Button onClick={() => { window.location.href = '/'; }}>
                            Go Home
                        </Button>
                    </div>
                </div>
            </div>
        );
    }
}
