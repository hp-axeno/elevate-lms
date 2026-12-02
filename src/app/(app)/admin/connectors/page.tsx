import { requirePerm } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { REGISTRY, EVENT_LABELS } from '@/lib/connectors/registry';
import { PageHeader } from '@/components/ui';
import { ConnectorsAdmin } from './connectors-admin';

export const metadata = { title: 'Connectors' };
export default async function Connectors() {
  await requirePerm('connectors.manage');
  const sb = await supabaseServer();
  const [{ data: conns }, { data: runs }] = await Promise.all([
    sb.from('connectors').select('*').order('created_at'), sb.from('connector_runs').select('*').order('created_at', { ascending: false }).limit(50),
  ]);
  const catalog = REGISTRY.map(({ test, dispatch, ...d }) => ({ ...d, canDispatch: !!dispatch })); // eslint-disable-line @typescript-eslint/no-unused-vars
  return (
    <div>
      <PageHeader eyebrow="Integrations" title="Connectors" subtitle="Plug the platform into your email, messaging, identity, HR, learning-record and AI services. Secrets are write-only and never leave the server." />
      <ConnectorsAdmin catalog={catalog} connectors={(conns ?? []) as never} runs={(runs ?? []) as never} eventLabels={EVENT_LABELS} site={process.env.NEXT_PUBLIC_SITE_URL ?? ''} />
    </div>
  );
}
