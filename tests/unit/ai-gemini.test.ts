import { describe, expect, it } from 'vitest';
import { GEMINI_DEFAULT_MODEL, geminiModelPath, geminiRequest, geminiText } from '../../src/lib/ai/generate';
import { byType } from '../../src/lib/connectors/registry';

describe('Gemini connector', () => {
  it('is listed as an AI connector with an optional model and a required key', () => {
    const d = byType('gemini')!;
    expect(d.category).toBe('AI');
    expect(d.config.find((f) => f.key === 'model')?.required).toBeFalsy();
    expect(d.secrets.find((f) => f.key === 'api_key')?.required).toBe(true);
  });
  it('uses the default model when blank and accepts a models/ prefix', () => {
    expect(geminiModelPath('')).toBe(`models/${GEMINI_DEFAULT_MODEL}`);
    expect(geminiModelPath(undefined)).toBe(`models/${GEMINI_DEFAULT_MODEL}`);
    expect(geminiModelPath(' models/gemini-2.5-flash ')).toBe('models/gemini-2.5-flash');
    expect(geminiModelPath('a/b?x=1')).not.toContain('?');
  });
  it('sends the key in a header, never in the URL, and asks for JSON', () => {
    const q = geminiRequest({ apiKey: 'SECRET' }, 'sys', 'usr', 500);
    expect(q.url).not.toContain('SECRET');
    expect(q.url.endsWith(':generateContent')).toBe(true);
    expect(q.headers['x-goog-api-key']).toBe('SECRET');
    expect(q.body.generationConfig).toEqual({ responseMimeType: 'application/json', maxOutputTokens: 500 });
    expect(q.body.systemInstruction.parts[0].text).toBe('sys');
    expect(q.body.contents[0].parts[0].text).toBe('usr');
  });
  it('reads reply text and explains empty replies', () => {
    expect(geminiText({ candidates: [{ content: { parts: [{ text: '{"a":' }, { text: '1}' }] } }] })).toBe('{"a":1}');
    expect(() => geminiText({ promptFeedback: { blockReason: 'SAFETY' } })).toThrow(/blocked: SAFETY/);
    expect(() => geminiText({ candidates: [{ finishReason: 'MAX_TOKENS' }] })).toThrow(/MAX_TOKENS/);
    expect(() => geminiText({})).toThrow(/no text/);
  });
});
