'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { Spinner, toast } from '@/components/ui';

export function EnrollButton({ itemType, itemId }: { itemType: 'module' | 'catalogue' | 'path'; itemId: string }) {
  const [busy, setBusy] = useState(false); const router = useRouter();
  return (
    <button className="btn-primary" disabled={busy} onClick={async () => {
      setBusy(true);
      const { error } = await supabaseBrowser().rpc('enroll_self', { p_item_type: itemType, p_item: itemId });
      setBusy(false);
      if (error) toast.error(error.message); else { toast.success('Added to your learning'); router.refresh(); }
    }}>{busy ? <Spinner /> : <Plus className="h-4 w-4" />}Add to my learning</button>
  );
}
