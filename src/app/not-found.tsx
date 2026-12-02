import Link from 'next/link';
export default function NotFound() {
  return (<div className="min-h-[70vh] flex flex-col items-center justify-center text-center p-6"><p className="eyebrow">404</p><h1 className="text-3xl caps font-light mt-2">Page not found</h1>
    <p className="text-muted mt-2">The page may have moved, or you may not have access.</p><Link href="/home" className="btn-primary mt-6">Go home</Link></div>);
}
