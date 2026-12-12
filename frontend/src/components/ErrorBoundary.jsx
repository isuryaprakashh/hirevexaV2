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
            <div className="min-h-screen flex items-center justify-center bg-gray-50 p-6" role="alert">
                <div className="text-center max-w-md">
                    <h1 className="text-xl font-bold text-gray-900 mb-2">Something went wrong</h1>
                    <p className="text-gray-600 mb-6">
                        An unexpected error occurred. Try refreshing the page, or go back to the homepage.
                    </p>
                    <div className="flex gap-3 justify-center">
                        <Button onClick={() => window.location.reload()} variant="outline">Refresh Page</Button>
                        <Button onClick={() => { window.location.href = '/'; }} className="bg-emerald-600 hover:bg-emerald-700 text-white">
                            Go Home
                        </Button>
                    </div>
                </div>
            </div>
        );
    }
}
