import { after } from 'next/server';
import { assertPerm, jsonError } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { ACCEPTED, MAX_BYTES, detectKind } from '@/lib/ai/extract';
import { runDocToCourse } from '@/lib/ai/job';

export const runtime = 'nodejs';
export const maxDuration = 300;

export async function POST(req: Request) {
  try {
    const s = await assertPerm('ai.generate');
    const form = await req.formData();
    const file = form.get('file');
    if (!(file instanceof File)) throw new Error('Attach a file');
    if (file.size > MAX_BYTES) throw new Error('File is larger than 25 MB');
    if (!ACCEPTED.some((ext) => file.name.toLowerCase().endsWith(ext))) throw new Error(`Unsupported file type. Use ${ACCEPTED.join(', ')}`);
    const bytes = new Uint8Array(await file.arrayBuffer());
    detectKind(file.name, bytes); // validates magic bytes (NF-15)
    const opts = {
      questionCount: Math.min(Math.max(Number(form.get('questionCount') ?? 10), 3), 30),
      passMark: Math.min(Math.max(Number(form.get('passMark') ?? 70), 0), 100),
      tone: (['professional', 'energetic', 'concise'].includes(String(form.get('tone'))) ? form.get('tone') : 'professional') as 'professional',
      audience: String(form.get('audience') ?? '').slice(0, 200),
      formats: String(form.get('formats') ?? 'mcq,true_false,multi,scenario').split(',').filter((f) => ['mcq', 'true_false', 'multi', 'scenario', 'match', 'ordering'].includes(f)),
      length: (['short', 'standard', 'long'].includes(String(form.get('length'))) ? form.get('length') : 'standard') as 'standard',
      interactive: String(form.get('interactive') ?? 'true') !== 'false',
      bonusXp: Math.min(Math.max(Number(form.get('bonusXp') ?? 50), 0), 1000),
      catalogueIds: String(form.get('catalogues') ?? '').split(',').filter(Boolean),
    };
    const sb = await supabaseServer();
    // keep the original source as a versioned asset when Storage is available
    let storagePath = `inline://${file.name}`;
    const path = `${s.profile.org_id}/${Date.now()}-${file.name.replace(/[^\w.-]+/g, '_')}`;
    const up = await sb.storage.from('sources').upload(path, bytes, { contentType: file.type || 'application/octet-stream' }).catch(() => ({ error: true }));
    if (!('error' in up) || !up.error) storagePath = `sources/${path}`;
    const { data: asset } = await sb.from('assets').insert({ org_id: s.profile.org_id, name: file.name, kind: 'document', created_by: s.userId }).select('id').single();
    if (asset) await sb.from('asset_versions').insert({ asset_id: asset.id, org_id: s.profile.org_id, version_no: 1, storage_path: storagePath, mime_type: file.type || 'application/octet-stream', size_bytes: file.size, created_by: s.userId });
    const { data: job, error } = await sb.from('ai_jobs').insert({ org_id: s.profile.org_id, kind: 'doc_to_course', status: 'queued', progress: 0, source_asset_id: asset?.id ?? null, source_name: file.name, options: opts, created_by: s.userId }).select('id').single();
    if (error) throw error;
    after(() => runDocToCourse(job.id, { name: file.name, bytes }, opts));
    return Response.json({ jobId: job.id }, { status: 202 });
  } catch (e) { return jsonError(e); }
}
