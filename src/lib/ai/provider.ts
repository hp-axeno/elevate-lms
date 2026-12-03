import 'server-only';
import { supabaseAdmin } from '../supabase/server';
import type { ProviderConfig } from './generate';

/** Resolve the AI provider for a tenant: enabled connector first (Admin > Connectors), then env fallback, else offline. */
export async function resolveProvider(orgId: string): Promise<ProviderConfig> {
  const db = supabaseAdmin();
  const { data: c } = await db.from('connectors').select('id,type,config').eq('org_id', orgId).eq('is_enabled', true).in('type', ['anthropic', 'openai', 'gemini', 'azure_openai']).order('created_at').limit(1).maybeSingle();
  if (c) {
    const { data: s } = await db.from('connector_secrets').select('secrets').eq('connector_id', c.id).maybeSingle();
    const key = (s?.secrets as { api_key?: string } | null)?.api_key;
    if (key) {
      if (c.type === 'anthropic') return { kind: 'anthropic', apiKey: key, model: c.config?.model };
      if (c.type === 'gemini') return { kind: 'gemini', apiKey: key, model: c.config?.model };
      if (c.type === 'openai') return { kind: 'openai', apiKey: key, model: c.config?.model, baseUrl: c.config?.base_url };
      return { kind: 'azure_openai', apiKey: key, endpoint: c.config?.endpoint, deployment: c.config?.deployment, apiVersion: c.config?.api_version };
    }
  }
  if (process.env.ANTHROPIC_API_KEY) return { kind: 'anthropic', apiKey: process.env.ANTHROPIC_API_KEY };
  if (process.env.OPENAI_API_KEY) return { kind: 'openai', apiKey: process.env.OPENAI_API_KEY };
  if (process.env.GEMINI_API_KEY) return { kind: 'gemini', apiKey: process.env.GEMINI_API_KEY };
  return { kind: 'offline' };
}
