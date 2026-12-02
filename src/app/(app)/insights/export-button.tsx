'use client';
import { Download } from 'lucide-react';
import { toCsv } from '@/lib/utils';
export function ExportButton({ rows, name }: { rows: Record<string, unknown>[]; name: string }) {
  return <button className="btn-outline" onClick={() => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([toCsv(rows)], { type: 'text/csv' })); a.download = `${name}.csv`; a.click();
    fetch('/api/audit', { method: 'POST', body: JSON.stringify({ action: 'export', entity: name, summary: `Exported ${rows.length} rows` }) });
  }}><Download className="h-4 w-4" />Export CSV</button>;
}
