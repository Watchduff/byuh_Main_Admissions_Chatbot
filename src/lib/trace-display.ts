// Plain-language labels for the admin answer-trace page. Browser-safe (no
// database imports).

/** Same cut-off the chat route uses before showing a result as a source link. */
export const SOURCE_DISTANCE_LIMIT = 0.7;

export type MatchStrength = { label: 'Strong' | 'Good' | 'Fair' | 'Weak'; color: string };

/**
 * How closely a piece of context matched the search, from its cosine distance
 * (0 = identical meaning). Bands are rules of thumb for this knowledge base:
 * exact Academic Advising answers land around 0.3–0.4.
 */
export function matchStrength(distance: number): MatchStrength {
  if (distance < 0.4) return { label: 'Strong', color: '#1f7a1f' };
  if (distance < 0.55) return { label: 'Good', color: '#4d7a1f' };
  if (distance <= SOURCE_DISTANCE_LIMIT) return { label: 'Fair', color: '#946f0a' };
  return { label: 'Weak', color: '#999999' };
}

/** "advising_faq" → "Academic Advising answer"; "financial_aid" → "financial aid". */
export function sourceLabel(source: string): string {
  if (source === 'advising_faq') return 'Academic Advising answer';
  return source.replace(/_/g, ' ');
}

/** The page a context chunk came from, without the advising-answer fragment. */
export function pageUrl(url: string): string {
  return url.replace(/#advising-faq-[^#]*$/, '');
}
