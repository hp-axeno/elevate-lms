'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle } from 'lucide-react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { LANGUAGES, LIMITS, linesToList, listToLines, parseWording, validateAiSettings, wordingToLines, type AiSettings } from '@/lib/ai/guardrail-config';
import { Field, Select, Spinner, Switch, Tabs, toast } from '@/components/ui';
import { fmtDateTime } from '@/lib/utils';

type Tab = 'voice' | 'rules' | 'log';
export type PromptLog = { ok: boolean; prompts: { jobId: string; author: string; document: string; prompt: string; at: string }[]; breaches: { author: string; count: number }[] };

/** The admin form. Every list is one item per line; the text is turned into clean lists only when saving. */
export function AiSettingsStudio({ initial, orgId, version, loadFailed, log }: { initial: AiSettings; orgId: string; version: number; loadFailed: boolean; log: PromptLog }) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('voice');
  const [busy, setBusy] = useState(false);
  const [voice, setVoice] = useState({ description: initial.brandVoice.description, audience: initial.brandVoice.audience, language: initial.brandVoice.language as string,
    examples: listToLines(initial.brandVoice.exampleSentences), wording: wordingToLines(initial.brandVoice.preferredWording) });
  const [rules, setRules] = useState({ ...initial.guardrails, allowedTopics: listToLines(initial.guardrails.allowedTopics), forbiddenTopics: listToLines(initial.guardrails.forbiddenTopics),
    bannedPhrases: listToLines(initial.guardrails.bannedPhrases), competitors: listToLines(initial.guardrails.competitors), requiredDisclaimers: listToLines(initial.guardrails.requiredDisclaimers),
    allowedContacts: listToLines(initial.guardrails.allowedContacts) });

  async function save() {
    const wording = parseWording(voice.wording);
    if (wording.badLines.length) return toast.error(`Preferred wording needs "avoid => use" on each line. Check: ${wording.badLines[0]}`);
    const checked = validateAiSettings({
      brandVoice: { description: voice.description, audience: voice.audience, language: voice.language as AiSettings['brandVoice']['language'], exampleSentences: linesToList(voice.examples, LIMITS.examples), preferredWording: wording.pairs },
      guardrails: { ...rules, allowedTopics: linesToList(rules.allowedTopics), forbiddenTopics: linesToList(rules.forbiddenTopics), bannedPhrases: linesToList(rules.bannedPhrases), competitors: linesToList(rules.competitors),
        requiredDisclaimers: linesToList(rules.requiredDisclaimers, LIMITS.disclaimers), allowedContacts: linesToList(rules.allowedContacts, LIMITS.contacts) },
    });
    if (!checked.ok) return toast.error(checked.errors[0] ?? 'Some settings are not valid');
    setBusy(true);
    try {
      const { error } = await supabaseBrowser().from('org_ai_settings').upsert({ org_id: orgId, brand_voice: checked.value.brandVoice, guardrails: checked.value.guardrails }, { onConflict: 'org_id' });
      if (error) return toast.error(error.message);
      toast.success('AI settings saved'); router.refresh();
    } catch (e) {
      toast.error((e as Error).message || 'Could not save the AI settings');
    } finally { setBusy(false); }
  }

  return (
    <div className="space-y-4 max-w-3xl">
      {loadFailed && (
        <p role="alert" className="flex items-start gap-2 rounded-brand border border-warning/50 px-4 py-3 text-sm text-warning">
          <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />The saved settings could not be read, so the fields below show defaults. Saving is switched off so nothing is overwritten. Reload the page to try again.
        </p>
      )}
      <Tabs tabs={[{ id: 'voice', label: 'Brand voice' }, { id: 'rules', label: 'Guardrails' }, { id: 'log', label: 'Prompt log' }]} value={tab} onChange={setTab} />

      {tab === 'voice' && (
        <div className="card p-5 grid md:grid-cols-2 gap-4">
          <Field label="How should courses sound?" hint="A few words or sentences, e.g. confident, warm, plain words." className="md:col-span-2">
            <textarea className="input" rows={3} maxLength={LIMITS.voiceChars} value={voice.description} onChange={(e) => setVoice({ ...voice, description: e.target.value })} />
          </Field>
          <Field label="Default audience" hint="Used when an author leaves the audience empty."><input className="input" maxLength={LIMITS.audienceChars} placeholder="e.g. Sales Consultants" value={voice.audience} onChange={(e) => setVoice({ ...voice, audience: e.target.value })} /></Field>
          <Field label="Language and spelling">
            <Select className="input" value={voice.language} onChange={(e) => setVoice({ ...voice, language: e.target.value })}>{LANGUAGES.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}</Select>
          </Field>
          <Field label="Example sentences in your voice" hint={`One per line, up to ${LIMITS.examples}.`} className="md:col-span-2">
            <textarea className="input" rows={4} value={voice.examples} onChange={(e) => setVoice({ ...voice, examples: e.target.value })} />
          </Field>
          <Field label="Preferred wording" hint='One per line as "avoid => use", e.g. customer => client.' className="md:col-span-2">
            <textarea className="input" rows={4} value={voice.wording} onChange={(e) => setVoice({ ...voice, wording: e.target.value })} />
          </Field>
        </div>
      )}

      {tab === 'rules' && (
        <div className="card p-5 grid md:grid-cols-2 gap-4">
          <Field label="Where may the AI get its facts?" className="md:col-span-2" hint="Guided lets the AI add general knowledge, always marked as such. Strict uses only the uploaded documents. Company figures, prices, dates and policies are never invented in either mode.">
            <Select className="input" value={rules.sourceMode} onChange={(e) => setRules({ ...rules, sourceMode: e.target.value === 'strict' ? 'strict' : 'guided' })}>
              <option value="guided">Guided: documents first, general knowledge allowed</option><option value="strict">Strict: only the uploaded documents</option>
            </Select>
          </Field>
          <Field label="Banned words and phrases" hint="One per line. Flagged in every draft."><textarea className="input" rows={5} value={rules.bannedPhrases} onChange={(e) => setRules({ ...rules, bannedPhrases: e.target.value })} /></Field>
          <Field label="Competitor names to avoid" hint="One per line."><textarea className="input" rows={5} value={rules.competitors} onChange={(e) => setRules({ ...rules, competitors: e.target.value })} /></Field>
          <Field label="Topics courses may cover" hint="One per line. Leave empty for no limit."><textarea className="input" rows={4} value={rules.allowedTopics} onChange={(e) => setRules({ ...rules, allowedTopics: e.target.value })} /></Field>
          <Field label="Topics courses must not cover" hint="One per line."><textarea className="input" rows={4} value={rules.forbiddenTopics} onChange={(e) => setRules({ ...rules, forbiddenTopics: e.target.value })} /></Field>
          <Field label="Required disclaimers" hint={`One per line, up to ${LIMITS.disclaimers}. Each must appear in the course.`} className="md:col-span-2"><textarea className="input" rows={3} value={rules.requiredDisclaimers} onChange={(e) => setRules({ ...rules, requiredDisclaimers: e.target.value })} /></Field>
          <div className="md:col-span-2 grid gap-2">
            <Switch checked={rules.noPricing} onChange={(v) => setRules({ ...rules, noPricing: v })} label="No prices or discounts" />
            <Switch checked={rules.noGuarantees} onChange={(v) => setRules({ ...rules, noGuarantees: v })} label="No guarantees or promises" />
            <Switch checked={rules.noLegalOrMedicalAdvice} onChange={(v) => setRules({ ...rules, noLegalOrMedicalAdvice: v })} label="No legal or medical advice" />
          </div>
          <Field label="Contact details that are allowed" hint="One per line, e.g. @yourcompany.com or a helpline number. Other emails and phone numbers are treated as personal data and stop generation." className="md:col-span-2">
            <textarea className="input" rows={3} value={rules.allowedContacts} onChange={(e) => setRules({ ...rules, allowedContacts: e.target.value })} />
          </Field>
          <div className="md:col-span-2"><Switch checked={rules.authorPromptsAllowed} onChange={(v) => setRules({ ...rules, authorPromptsAllowed: v })} label="Let authors write their own instructions for the AI" /></div>
          <Field label="Longest author instruction (characters)" hint={`Between ${LIMITS.promptMin} and ${LIMITS.promptMax}.`}>
            <input type="number" className="input" min={LIMITS.promptMin} max={LIMITS.promptMax} value={rules.maxPromptChars} onChange={(e) => setRules({ ...rules, maxPromptChars: Number(e.target.value) })} />
          </Field>
        </div>
      )}

      {tab === 'log' && (
        <div className="grid gap-4">
          {!log.ok && (
            <div className="card p-4 border-warning/40 text-sm flex items-start gap-2" role="alert"><AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />The prompt log could not be read. Reload the page to try again.</div>
          )}
          <section className="card p-5" aria-label="Rule breaches in the last 30 days">
            <p className="eyebrow mb-2">Rule breaches, last 30 days</p>
            {log.breaches.length === 0
              ? <p className="text-sm text-muted">No one has broken the AI rules in the last 30 days.</p>
              : <ul className="divide-y divide-line text-sm">{log.breaches.map((b) => <li key={b.author} className="py-2 flex justify-between gap-3"><span>{b.author}</span><span className="text-muted">{b.count} breach{b.count > 1 ? 'es' : ''}{b.count > 1 ? ' · admins notified' : ' · warned'}</span></li>)}</ul>}
          </section>
          <section className="card p-5" aria-label="Author instructions">
            <p className="eyebrow mb-1">What authors asked the AI</p>
            <p className="text-xs text-muted mb-3">The latest 50 instructions. Kept until the course or job is deleted. Only admins with this permission can see them.</p>
            {log.prompts.length === 0
              ? <p className="text-sm text-muted">No instructions yet. They appear here when authors use the instructions box.</p>
              : <ul className="divide-y divide-line">{log.prompts.map((p) => (
                  <li key={p.jobId} className="py-3 text-sm">
                    <p className="text-xs text-muted">{fmtDateTime(p.at)} · {p.author} · {p.document}</p>
                    <p className="mt-1 whitespace-pre-wrap break-words">{p.prompt}</p>
                  </li>))}</ul>}
          </section>
        </div>
      )}

      {tab !== 'log' && (
      <div className="sticky bottom-16 lg:bottom-0 z-20 flex flex-wrap items-center gap-3 rounded-card border border-line bg-card px-4 py-3 shadow-[0_-8px_20px_-12px_rgb(0_0_0/.15)]">
        <button className="btn-primary h-11 px-6" onClick={save} disabled={busy || loadFailed}>{busy && <Spinner />}Save AI settings</button>
        <span className="text-xs text-muted">{version > 0 ? `Saved version ${version}` : 'Not saved yet: courses use the built-in defaults'}</span>
      </div>
      )}
    </div>
  );
}
