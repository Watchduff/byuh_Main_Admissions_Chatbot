/**
 * Unit tests for how the system prompt is assembled (src/prompt/index.ts).
 * Behavior checks: ordering, context placement, the support toggle, and that
 * no employee is hardcoded into the rules.
 */
import { describe, expect, it } from 'vitest';
import { buildSystemPrompt, loadSoul } from '@/prompt';
import { RULES } from '@/prompt/rules';

describe('buildSystemPrompt', () => {
  const context = '[From: https://oit.byuh.edu/contact-us (oit)]\nSpeak with us at (808) 675-3921.';

  it('puts persona first, then rules, and the retrieved context last', () => {
    const prompt = buildSystemPrompt({ supportEnabled: false, context });
    const soulAt = prompt.indexOf(loadSoul().slice(0, 40));
    const rulesAt = prompt.indexOf(RULES.slice(0, 40));
    const contextAt = prompt.indexOf(`Context:\n${context}`);
    expect(soulAt).toBe(0);
    expect(rulesAt).toBeGreaterThan(soulAt);
    expect(contextAt).toBeGreaterThan(rulesAt);
    expect(prompt.endsWith(context)).toBe(true);
  });

  it('strips editor comments from soul.md', () => {
    expect(loadSoul()).not.toContain('<!--');
  });

  it('only offers the human handoff when support is enabled', () => {
    expect(buildSystemPrompt({ supportEnabled: true, context }).includes('redirectToSupport')).toBe(true);
    expect(buildSystemPrompt({ supportEnabled: false, context }).includes('redirectToSupport')).toBe(false);
  });

  it('does not hardcode any current or former jobholder into the rules', () => {
    // Names that appear in the knowledge base for IT/leadership roles. The
    // rules must stay generic so they never go stale when roles change.
    for (const name of ['Kimak', 'Carter', 'Sewell', 'Schlag', 'Kauwe']) {
      expect(RULES, name).not.toContain(name);
    }
  });
});
