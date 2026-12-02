export default function Loading() {
  return (<div className="space-y-4" aria-busy="true" aria-label="Loading"><div className="skeleton h-10 w-64" /><div className="skeleton h-40 w-full" /><div className="grid md:grid-cols-3 gap-3"><div className="skeleton h-32" /><div className="skeleton h-32" /><div className="skeleton h-32" /></div></div>);
}
