import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { Lock } from 'lucide-react';
import { requireSession } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { UUID_RE, courseUrl } from '@/lib/urls';
import { Empty } from '@/components/ui';
import { ScormPlayer } from '@/components/scorm-player';
import { ModulePlayer } from './player';
import { ExplainerHost } from '@/components/explainer-host';
import { ExplainerSchema } from '@/lib/explainer/types';
import { renderDefinition } from '@/lib/explainer/visuals';
import { Comments } from './comments';

async function resolve(param: string) {
  const sb = await supabaseServer();
  const q = sb.from('modules').select('id,slug,title,description');
  const { data } = await (UUID_RE.test(param) ? q.eq('id', param) : q.eq('slug', decodeURIComponent(param))).maybeSingle();
  return data;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const m = await resolve((await params).slug);
  return m ? { title: m.title, description: m.description?.slice(0, 160), alternates: { canonical: courseUrl(m) } } : { title: 'Course' };
}

export default async function CoursePage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ preview?: string }> }) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const s = await requireSession();
  const found = await resolve(slug);
  // old links by id → permanent, readable address
  if (found && UUID_RE.test(slug) && found.slug) redirect(courseUrl(found) + (sp.preview ? '?preview=1' : ''));
  const sb = await supabaseServer();
  const { data, error } = found ? await sb.rpc('get_learner_module', { p_module: found.id }) : { data: null, error: true };
  if (error || !data || !found) return <Empty icon={<Lock className="h-8 w-8" />} title="This course is not available to you" text="It may be unpublished, expired or outside your audience." action={<Link href="/learn" className="btn-outline">Back to Explore</Link>} />;
  const id = found.id;
  const preview = s.perms.has('content.create') && (data.module.status !== 'published' || !!sp.preview);
  if (data.version.content?.scorm) {
    return (
      <div className="space-y-10">
        <ScormPlayer module={data.module} preview={preview && data.module.status !== 'published'} celebrations={s.profile.preferences?.celebrations !== false} passed={data.passed} />
        <Comments moduleId={id} me={{ id: s.userId, orgId: s.profile.org_id, canModerate: s.perms.has('community.moderate') || s.perms.has('content.create') }} />
      </div>
    );
  }
  const [{ data: aids }, { data: fb }, { data: sessions }, { data: badge }, { data: ex }, { data: exp }] = await Promise.all([
    sb.from('job_aids').select('id,title,description,url').contains('module_ids', [id]),
    sb.from('module_feedback').select('rating,comment').eq('user_id', s.userId).eq('module_id', id).maybeSingle(),
    sb.from('live_sessions').select('id,title,starts_at').eq('module_id', id).gte('starts_at', new Date().toISOString()).limit(2),
    data.module.gamification?.completion_badge_id ? sb.from('badges').select('name,icon,color').eq('id', data.module.gamification.completion_badge_id).maybeSingle() : Promise.resolve({ data: null }),
    sb.from('module_explainers').select('definition,reward_xp').eq('module_id', id).eq('enabled', true).maybeSingle(),
    sb.from('explainer_progress').select('flags,location,completed_at').eq('module_id', id).eq('user_id', s.userId).maybeSingle(),
  ]);
  // animated explainer (SCORM content object) at the top of the course page; the written lesson and quiz below are unchanged
  const exDef = ex ? ExplainerSchema.safeParse(ex.definition) : null;
  const explainer = exDef?.success ? (
    <ExplainerHost moduleId={id} def={renderDefinition(exDef.data)} rewardXp={ex!.reward_xp}
      initial={{ location: exp?.location ?? '', suspend: exp?.flags ? JSON.stringify({ v: 1, w: exp.flags }) : '', status: exp?.completed_at ? 'completed' : exp ? 'incomplete' : 'unknown' }} />
  ) : null;
  return (
    <div className="space-y-10">
      <ModulePlayer data={data} me={{ id: s.userId, orgId: s.profile.org_id, sound: !!s.profile.preferences?.sound, celebrations: s.profile.preferences?.celebrations !== false }}
        jobAids={aids ?? []} myRating={fb?.rating ?? null} sessions={sessions ?? []} preview={preview} rewardBadge={badge ?? null} explainer={explainer} />
      <Comments moduleId={id} me={{ id: s.userId, orgId: s.profile.org_id, canModerate: s.perms.has('community.moderate') || s.perms.has('content.create') }} />
    </div>
  );
}
