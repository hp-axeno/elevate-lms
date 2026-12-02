'use client';
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (<div className="min-h-[60vh] flex flex-col items-center justify-center text-center p-6"><p className="eyebrow">Something went wrong</p><h1 className="text-2xl caps font-light mt-2">We could not load this page</h1>
    <p className="text-muted mt-2 text-sm max-w-md">{error.message || 'Please try again.'}{error.digest && <span className="block text-xs mt-1">Reference {error.digest}</span>}</p>
    <button className="btn-primary mt-6" onClick={reset}>Try again</button></div>);
}
