'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileSearch,
  Info,
  MessageSquareText,
  Search,
  Wrench,
} from 'lucide-react';
import AdminPageHeader, { formatTimestamp } from '@/components/admin/AdminPageHeader';
import { matchStrength, pageUrl, sourceLabel, SOURCE_DISTANCE_LIMIT } from '@/lib/trace-display';

interface TraceChunk {
  rank: number;
  url: string;
  title: string;
  source: string;
  distance: number;
  foundBy: ('rewrite' | 'original')[];
  shown: boolean;
  content: string;
}

interface TraceResponse {
  messageId: number;
  conversationId: string;
  conversationTitle: string;
  question: string | null;
  answer: string;
  answeredAt: string;
  savedSources: { url: string; title: string }[];
  trace: {
    kind: 'answer' | 'applicant_type_question';
    question: string;
    searchQueries: string[];
    chunks: TraceChunk[];
    toolCalls: { tool: string; input: unknown; output: unknown }[];
    supportEnabled: boolean | null;
    model: string | null;
    durationMs: number | null;
  } | null;
}

const card = 'bg-white rounded-xl border shadow-sm overflow-hidden';
const border = { borderColor: '#e6e6e6' };

const TOOL_NAMES: Record<string, string> = {
  getCountryCriteria: 'Looked up country admission criteria',
  redirectToSupport: 'Passed the question to the support team',
};

function CardHeader({ icon: Icon, title, note }: { icon: typeof Search; title: string; note?: string }) {
  return (
    <div className="px-4 py-3 border-b flex items-center gap-2" style={{ borderColor: '#f0f0f0' }}>
      <Icon size={14} style={{ color: '#ba0c2f' }} />
      <h2 className="text-[14px] font-semibold" style={{ color: '#141414' }}>
        {title}
      </h2>
      {note && (
        <span className="text-[11px]" style={{ color: '#999' }}>
          {note}
        </span>
      )}
    </div>
  );
}

function ChunkRow({ c, twoSearches }: { c: TraceChunk; twoSearches: boolean }) {
  const [open, setOpen] = useState(false);
  const match = matchStrength(c.distance);
  const page = pageUrl(c.url);
  return (
    <li className="border-t" style={{ borderColor: '#f5f5f5' }}>
      <button
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full text-left px-4 py-3 flex items-start gap-3 hover:bg-gray-50 transition-colors cursor-pointer"
      >
        <span className="shrink-0 w-6 text-[12px] font-semibold tabular-nums pt-0.5" style={{ color: '#999' }}>
          #{c.rank}
        </span>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-[13px] font-semibold truncate" style={{ color: '#141414' }}>
              {c.title || page}
            </span>
            {c.shown && (
              <span
                className="text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded-full"
                style={{ background: 'rgba(148, 111, 10, 0.1)', color: '#946f0a' }}
              >
                Shown as source
              </span>
            )}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px]" style={{ color: '#888' }}>
            <span className="capitalize">{sourceLabel(c.source)}</span>
            <span>·</span>
            <span style={{ color: match.color, fontWeight: 600 }}>{match.label} match</span>
            <span className="tabular-nums">({c.distance.toFixed(3)})</span>
            {twoSearches && (
              <>
                <span>·</span>
                <span>
                  Found by{' '}
                  {c.foundBy.length === 2
                    ? 'both searches'
                    : c.foundBy[0] === 'original'
                      ? "the student's own words"
                      : 'the rewritten search'}
                </span>
              </>
            )}
          </div>
        </div>
        {open ? (
          <ChevronDown size={15} className="shrink-0 mt-0.5" style={{ color: '#999' }} />
        ) : (
          <ChevronRight size={15} className="shrink-0 mt-0.5" style={{ color: '#999' }} />
        )}
      </button>
      {open && (
        <div className="px-4 pb-4 pl-13">
          <a
            href={page}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[12px] font-medium hover:underline break-all"
            style={{ color: '#ba0c2f' }}
          >
            <ExternalLink size={11} className="shrink-0" /> {page}
          </a>
          <pre
            className="mt-2 whitespace-pre-wrap rounded-lg border p-3 text-[12px] leading-relaxed font-sans max-h-80 overflow-y-auto"
            style={{ borderColor: '#f0f0f0', background: '#fafafb', color: '#333' }}
          >
            {c.content}
          </pre>
        </div>
      )}
    </li>
  );
}

export default function AnswerTracePage() {
  const { messageId } = useParams<{ messageId: string }>();
  const [data, setData] = useState<TraceResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/traces/${messageId}`, { cache: 'no-store' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || `Failed: ${res.status}`);
      setData(body);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load the trace');
    } finally {
      setLoading(false);
    }
  }, [messageId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial load, same pattern as the other admin pages
    load();
  }, [load]);

  const t = data?.trace;
  const shownCount = t?.chunks.filter((c) => c.shown).length ?? 0;

  return (
    <div className="min-h-dvh" style={{ background: '#f6f6f8' }}>
      <AdminPageHeader
        title="Answer trace"
        subtitle="How the assistant produced this answer — what it searched for and what it was given"
        onRefresh={load}
        loading={loading}
      />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-5">
        {data && (
          <Link
            href={`/conversations?id=${data.conversationId}`}
            className="inline-flex items-center gap-1.5 text-[13px] font-medium hover:underline"
            style={{ color: '#ba0c2f' }}
          >
            <ArrowLeft size={14} /> Back to &ldquo;{data.conversationTitle}&rdquo;
          </Link>
        )}

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-800 rounded-lg px-4 py-3 text-sm">{error}</div>
        )}
        {!data && loading && (
          <p className="text-center py-16 text-sm" style={{ color: '#999' }}>
            Loading trace…
          </p>
        )}

        {data && (
          <>
            {/* Question and answer */}
            <section className={card} style={border}>
              <CardHeader icon={MessageSquareText} title="Question and answer" note={formatTimestamp(data.answeredAt)} />
              <div className="px-4 py-3 space-y-3">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider mb-1" style={{ color: '#999' }}>
                    Student
                  </div>
                  <div
                    className="rounded-lg px-3.5 py-2.5 text-[13.5px] whitespace-pre-wrap"
                    style={{ background: '#f6f6f8', borderLeft: '3px solid #c4c4c4', color: '#141414' }}
                  >
                    {data.question ?? '(no question found)'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider mb-1" style={{ color: '#999' }}>
                    Assistant
                  </div>
                  <div
                    className="rounded-lg px-3.5 py-2.5 text-[13.5px] leading-relaxed prose prose-sm max-w-none prose-p:my-1.5 prose-ul:my-1.5 prose-li:my-0.5"
                    style={{ background: 'rgba(186, 12, 47, 0.04)', borderLeft: '3px solid #ba0c2f', color: '#141414' }}
                  >
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{data.answer}</ReactMarkdown>
                  </div>
                </div>
              </div>
            </section>

            {!t && (
              <section className={card} style={border}>
                <CardHeader icon={Info} title="No trace for this answer" />
                <div className="px-4 py-3 text-[13px] space-y-2" style={{ color: '#444' }}>
                  <p>
                    Traces are recorded for answers given after this feature was added. For this older answer, only the
                    source links the student saw were saved:
                  </p>
                  {data.savedSources.length === 0 ? (
                    <p style={{ color: '#999' }}>No source links were shown.</p>
                  ) : (
                    <ul className="list-disc pl-5 space-y-1">
                      {data.savedSources.map((s) => (
                        <li key={s.url}>
                          <a href={s.url} target="_blank" rel="noopener noreferrer" className="hover:underline" style={{ color: '#ba0c2f' }}>
                            {s.title || s.url}
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </section>
            )}

            {t?.kind === 'applicant_type_question' && (
              <section className={card} style={border}>
                <CardHeader icon={Info} title="No search was needed" />
                <p className="px-4 py-3 text-[13px]" style={{ color: '#444' }}>
                  The question was about admission deadlines or documents, which differ for international and U.S.
                  domestic applicants. The assistant asked which one the student is before searching, so no information
                  was looked up for this reply.
                </p>
              </section>
            )}

            {t?.kind === 'answer' && (
              <>
                {/* What it searched for */}
                <section className={card} style={border}>
                  <CardHeader icon={Search} title="What it searched for" />
                  <div className="px-4 py-3 text-[13px] space-y-2" style={{ color: '#141414' }}>
                    <div className="flex gap-2">
                      <span className="shrink-0 w-40 text-[12px]" style={{ color: '#888' }}>
                        {t.searchQueries.length > 1 ? 'Rewritten search' : 'Search'}
                      </span>
                      <span className="font-medium">{t.searchQueries[0]}</span>
                    </div>
                    {t.searchQueries.length > 1 && (
                      <div className="flex gap-2">
                        <span className="shrink-0 w-40 text-[12px]" style={{ color: '#888' }}>
                          Student&apos;s own words
                        </span>
                        <span className="font-medium">{t.searchQueries[1]}</span>
                      </div>
                    )}
                    <p className="text-[11px] pt-1" style={{ color: '#999' }}>
                      {t.searchQueries.length > 1
                        ? 'Follow-up questions are rewritten using the earlier messages, and the student’s own words are searched too, so neither can lose what was asked.'
                        : 'The first question in a conversation is searched as typed.'}
                    </p>
                  </div>
                </section>

                {/* Tools */}
                {t.toolCalls.length > 0 && (
                  <section className={card} style={border}>
                    <CardHeader icon={Wrench} title="Tools used" />
                    <ul>
                      {t.toolCalls.map((call, i) => (
                        <li key={i} className="px-4 py-3 border-t first:border-t-0 text-[13px]" style={{ borderColor: '#f5f5f5' }}>
                          <p className="font-semibold" style={{ color: '#141414' }}>
                            {TOOL_NAMES[call.tool] ?? call.tool}
                          </p>
                          <details className="mt-1">
                            <summary className="text-[12px] cursor-pointer" style={{ color: '#ba0c2f' }}>
                              Show what was sent and returned
                            </summary>
                            <pre
                              className="mt-2 whitespace-pre-wrap rounded-lg border p-3 text-[11.5px] max-h-80 overflow-y-auto"
                              style={{ borderColor: '#f0f0f0', background: '#fafafb', color: '#333' }}
                            >
                              {JSON.stringify({ input: call.input, output: call.output }, null, 2)}
                            </pre>
                          </details>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                {/* Context */}
                <section className={card} style={border}>
                  <CardHeader
                    icon={FileSearch}
                    title="Information the assistant was given"
                    note={`(${t.chunks.length} pieces, ${shownCount} shown as sources)`}
                  />
                  <p className="px-4 pt-3 text-[12px]" style={{ color: '#666' }}>
                    The assistant is told to answer only from these. Nearest match first. Only matches up to{' '}
                    {SOURCE_DISTANCE_LIMIT} are eligible to be shown as source links, and at most 5 are shown. Click a row
                    to read the exact text it was given.
                  </p>
                  {t.chunks.length === 0 ? (
                    <p className="px-4 py-6 text-center text-[13px]" style={{ color: '#999' }}>
                      Nothing was found.
                    </p>
                  ) : (
                    <ul className="mt-2">
                      {t.chunks.map((c) => (
                        <ChunkRow key={c.rank} c={c} twoSearches={t.searchQueries.length > 1} />
                      ))}
                    </ul>
                  )}
                </section>

                <p className="text-[11px] text-center" style={{ color: '#999' }}>
                  {t.model ? `Model: ${t.model}` : ''}
                  {t.durationMs !== null ? ` · ${(t.durationMs / 1000).toFixed(1)} s` : ''}
                  {t.supportEnabled !== null ? ` · Human support ${t.supportEnabled ? 'on' : 'off'}` : ''}
                </p>
              </>
            )}
          </>
        )}
      </main>
    </div>
  );
}
