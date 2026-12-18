// Keyword topics for the Overview page's "Top topics" card. Each conversation
// is counted once, under the first topic (in this order) whose keywords appear
// in its opening question; anything else is "Other". This is a rough guide to
// what visitors ask about, not an exact classification.
export const ADMISSIONS_TOPICS: { label: string; keywords: string[] }[] = [
  {
    label: 'English tests',
    keywords: ['english test', 'toefl', 'ielts', 'duolingo', 'elat', 'pte', 'english proficiency', 'language test'],
  },
  {
    label: 'I-20 and visa',
    keywords: ['i-20', 'i20', 'visa', 'sevis', 'immigration', 'passport', 'embassy', 'f-1', 'f1 visa'],
  },
  {
    label: 'Cost and scholarships',
    keywords: ['tuition', 'cost', 'fee', 'fees', 'scholarship', 'scholarships', 'financial', 'pay', 'payment', 'price', 'afford', 'ipl', 'sponsor'],
  },
  {
    label: 'Deadlines',
    keywords: ['deadline', 'deadlines', 'due date', 'when is', 'last day', 'priority date'],
  },
  {
    label: 'Transfer students',
    keywords: ['transfer', 'transferring', 'credits', 'credit transfer'],
  },
  {
    label: 'Requirements and documents',
    keywords: ['requirement', 'requirements', 'transcript', 'transcripts', 'gpa', 'grades', 'criteria', 'document', 'documents', 'endorsement', 'recommendation', 'eligible', 'eligibility'],
  },
  {
    label: 'Applying',
    keywords: ['apply', 'applying', 'application', 'admission', 'admissions', 'admitted', 'accepted', 'acceptance', 'decision', 'status'],
  },
  {
    label: 'Housing and campus life',
    keywords: ['housing', 'dorm', 'dorms', 'roommate', 'meal', 'campus', 'laie', 'live on'],
  },
  {
    label: 'Programs and majors',
    keywords: ['major', 'majors', 'program', 'programs', 'degree', 'course', 'courses', 'class', 'classes', 'minor'],
  },
];

export const OTHER_TOPIC = 'Other';

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Whole-word (or whole-phrase) matching, so "pay" does not match "paypal" and
// "class" does not match "classic".
const TOPIC_PATTERNS = ADMISSIONS_TOPICS.map((t) => ({
  label: t.label,
  pattern: new RegExp(`(?:^|[^a-z0-9])(?:${t.keywords.map(escapeRegex).join('|')})(?=$|[^a-z0-9])`, 'i'),
}));

/** The topic a question belongs to, or "Other". */
export function classifyTopic(question: string): string {
  for (const t of TOPIC_PATTERNS) {
    if (t.pattern.test(question)) return t.label;
  }
  return OTHER_TOPIC;
}

export type TopicCount = { label: string; count: number; pct: number };

/**
 * Counts questions per topic, most common first. Topics with no questions are
 * left out; "Other" is always listed last.
 */
export function countTopics(questions: string[]): TopicCount[] {
  const counts = new Map<string, number>();
  for (const q of questions) {
    const label = classifyTopic(q);
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const total = questions.length;
  const rows = [...counts.entries()].map(([label, count]) => ({
    label,
    count,
    pct: total > 0 ? Math.round((count / total) * 100) : 0,
  }));
  return rows.sort((a, b) => {
    if (a.label === OTHER_TOPIC) return 1;
    if (b.label === OTHER_TOPIC) return -1;
    return b.count - a.count || a.label.localeCompare(b.label);
  });
}
