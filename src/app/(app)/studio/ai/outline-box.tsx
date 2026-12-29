'use client';
import { CheckCircle2, AlertTriangle, Lightbulb } from 'lucide-react';
import { OUTLINE_EXAMPLE, OUTLINE_WORDS, SLOT_LABEL, MAX_SLOTS, parseOutline } from '@/lib/ai/templates';

/**
 * "Your own outline": one scene per line. Shows how each line was understood, suggests a fix for a typo, and only lets the author confirm
 * once every line is understood. Any edit after confirming asks for the confirmation again.
 */
export function OutlineBox({ text, onText, confirmed, onConfirm }: { text: string; onText: (t: string) => void; confirmed: boolean; onConfirm: (v: boolean) => void }) {
  const parsed = parseOutline(text);
  /** Replaces the scene word on line n. With a colon only the word before it changes. Without one, a suggestion replaces the whole (typo) line, and a pick keeps the author's text as the description. */
  const fixLine = (n: number, word: string, keepText: boolean) => {
    const lines = text.split(/\r?\n/); let seen = 0;
    const out = lines.map((l) => { if (!l.trim()) return l; seen += 1; if (seen !== n) return l; const colon = l.indexOf(':'); return colon >= 0 ? `${word}${l.slice(colon)}` : keepText ? `${word}: ${l.trim()}` : word; });
    onText(out.join('\n'));
  };
  return (
    <div className="mt-4 rounded-brand border border-line p-4 space-y-3" aria-label="Your own outline">
      <div className="flex items-start justify-between gap-3">
        <label htmlFor="outline-text" className="label mb-0">Your outline <span className="text-muted font-normal">(one scene per line, up to {MAX_SLOTS})</span></label>
        <button type="button" className="btn-outline text-xs" onClick={() => onText(OUTLINE_EXAMPLE)}>Use the example</button>
      </div>
      <textarea id="outline-text" className="input font-mono text-sm" rows={9} spellCheck={false} maxLength={8000} value={text} onChange={(e) => onText(e.target.value)}
        placeholder={'Scene type: what it should do\nScene type: what it should do'} aria-describedby="outline-help" />

      <div id="outline-help" className="rounded-brand bg-surface p-3 text-sm space-y-2">
        <p className="flex items-start gap-2"><Lightbulb className="h-4 w-4 mt-0.5 shrink-0 text-accent" aria-hidden="true" /><span><b>How to write it.</b> Each line is <b>a scene type</b>, a colon, then <b>what that scene should do</b>. Add <b>(optional)</b> at the end of a line if the course can leave that scene out when the document has nothing for it.</span></p>
        <pre className="text-xs whitespace-pre-wrap rounded-brand bg-card border border-line p-2">{`Scenario: a customer arrives angry about a late delivery\n└─ scene type ─┘  └──────── what it should do ────────┘`}</pre>
        <details>
          <summary className="cursor-pointer text-xs font-medium">Scene types you can use</summary>
          <ul className="mt-2 grid sm:grid-cols-2 gap-x-4 gap-y-1 text-xs">{OUTLINE_WORDS.map((w) => <li key={w.scene}><b>{w.scene}</b> <span className="text-muted">also: {w.also}</span></li>)}</ul>
        </details>
      </div>

      {parsed.lines.length > 0 && (
        <ol className="space-y-1.5" aria-label="How your outline was understood">
          {parsed.lines.map((l) => (
            <li key={l.n} className={`flex flex-wrap items-start gap-2 rounded-brand border px-3 py-2 text-sm ${l.ok ? 'border-line' : 'border-danger/50'}`}>
              <span className="text-xs text-muted w-5 shrink-0 pt-0.5">{l.n}</span>
              {l.ok ? (
                <>
                  <span className="chip border border-line text-[11px] shrink-0">{SLOT_LABEL[l.type!]}</span>
                  <span className="min-w-0 flex-1">{l.purpose}{!l.required && <span className="text-muted"> (optional)</span>}</span>
                </>
              ) : (
                <span role="alert" className="min-w-0 flex-1 text-danger">
                  <AlertTriangle className="inline h-4 w-4 mr-1 -mt-0.5" aria-hidden="true" />{l.problem} <span className="text-muted">“{l.raw.slice(0, 80)}”</span>
                  {l.suggestion && <> <button type="button" className="underline text-accent" onClick={() => fixLine(l.n, l.suggestion!, false)}>Did you mean “{l.suggestion}”? Use it</button></>}
                  <span className="mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-label={`Pick a scene type for line ${l.n}`}>
                    <span className="text-xs text-muted">Or pick one:</span>
                    {OUTLINE_WORDS.map((w) => <button key={w.scene} type="button" className="chip border border-line text-[11px] text-ink hover:border-accent hover:text-accent" onClick={() => fixLine(l.n, w.scene, true)}>{w.scene}</button>)}
                  </span>
                </span>
              )}
            </li>
          ))}
        </ol>
      )}
      {parsed.errors.filter((e) => !/^\d* ?lines? (need|needs) fixing|^Line \d+ needs fixing/.test(e)).map((e) => <p key={e} role="alert" className="text-sm text-danger">{e}</p>)}

      <div className="flex items-center gap-3">
        <button type="button" className="btn-primary" disabled={!parsed.ok || confirmed} onClick={() => onConfirm(true)}>{confirmed ? 'Outline confirmed' : 'Use this outline'}</button>
        {confirmed && <span className="flex items-center gap-1 text-sm text-success"><CheckCircle2 className="h-4 w-4" aria-hidden="true" />{parsed.slots.length} scenes locked in. Edit the text to change it.</span>}
        {!confirmed && parsed.ok && <span className="text-xs text-muted">Every line was understood. Confirm to continue.</span>}
      </div>
    </div>
  );
}
