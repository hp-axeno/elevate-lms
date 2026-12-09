'use client';
import { Download } from 'lucide-react';
import { toCsv } from '@/lib/utils';
import { saveFile } from '@/lib/save-file';
import { toast } from '@/components/ui';
export function ExportButton({ rows, name }: { rows: Record<string, unknown>[]; name: string }) {
  return <button className="btn-outline" onClick={() => {
    saveFile({ filename: `${name}.csv`, mime: 'text/csv', text: toCsv(rows) }).catch((e: Error) => toast.error(e.message || 'The file could not be saved.'));
    fetch('/api/audit', { method: 'POST', body: JSON.stringify({ action: 'export', entity: name, summary: `Exported ${rows.length} rows` }) });
  }}><Download className="h-4 w-4" />Export CSV</button>;
}
