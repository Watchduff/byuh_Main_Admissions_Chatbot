/**
 * Live grounding eval: runs every case in cases.ts through the real retrieval
 * and model (OpenAI + the Neon knowledge base), grades each answer, and saves
 * a JSON report. Read-only against the database.
 *
 * Costs a few cents per run (gpt-4o-mini + embeddings). Answers vary between
 * runs, so each case runs several times and the report shows a pass rate.
 *
 *   pnpm eval:grounding                      # 3 runs per case, label "run"
 *   pnpm eval:grounding --label baseline --runs 5
 *   pnpm eval:grounding --only it-manager-title,cio-current
 */
import { mkdirSync, writeFileSync } from 'fs';
import path from 'path';
import { CASES } from './cases';
import { globalChecks } from './grade';
import { answer, closeEvalDb, retrieve } from './retrieve';

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const label = arg('label') ?? 'run';
const runs = Math.max(1, Number(arg('runs') ?? 3));
const only = arg('only')?.split(',');

async function main() {
  const cases = only ? CASES.filter((c) => only.includes(c.id)) : CASES;
  const report: Array<Record<string, unknown>> = [];
  let totalPass = 0;
  let total = 0;

  for (const c of cases) {
    const retrieval = await retrieve(c.question);
    const retrievedUrls = [...new Set(retrieval.chunks.map((ch) => ch.url))];
    const attempts = [];
    for (let i = 0; i < runs; i++) {
      const out = await answer(c.question, retrieval);
      const failures = [...c.check(out.text), ...globalChecks(out.text, { retrievedUrls, context: retrieval.context })];
      attempts.push({ answer: out.text, gated: out.gated, pass: failures.length === 0, failures });
    }
    const passes = attempts.filter((a) => a.pass).length;
    totalPass += passes;
    total += attempts.length;
    console.log(`${passes === runs ? 'PASS' : passes === 0 ? 'FAIL' : 'MIXED'}  ${passes}/${runs}  ${c.id}  [${c.category}, ${c.kind}]`);
    for (const a of attempts.filter((x) => !x.pass).slice(0, 1)) console.log(`        ↳ ${a.failures.join(' | ')}`);
    report.push({
      id: c.id,
      category: c.category,
      kind: c.kind,
      question: c.question,
      expected: c.expected,
      searchQuery: retrieval.searchQuery,
      retrieved: retrieval.chunks.map((ch) => ({ url: ch.url, distance: Number(ch.distance.toFixed(3)) })),
      shownSources: retrieval.shownSources,
      passRate: `${passes}/${runs}`,
      attempts,
    });
  }

  console.log(`\nTotal: ${totalPass}/${total} answers passed (${cases.length} cases × ${runs} runs)`);
  const dir = path.join(process.cwd(), 'evals', 'grounding', 'results');
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${label}.json`);
  writeFileSync(
    file,
    JSON.stringify({ label, ranAt: new Date().toISOString(), runsPerCase: runs, totalPass, total, cases: report }, null, 2)
  );
  console.log(`Saved ${path.relative(process.cwd(), file)}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => closeEvalDb());
