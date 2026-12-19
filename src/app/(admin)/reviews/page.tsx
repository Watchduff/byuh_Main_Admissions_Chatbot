'use client';

import { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  ExternalLink,
  Flag,
  RefreshCw,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import AdminMenu from '@/components/AdminMenu';
import ChatbotBadge from '@/components/admin/ChatbotBadge';
import ChatbotSelect from '@/components/admin/ChatbotSelect';

interface Review {
  id: string;
  messageId: number | null;
  conversationId: string | null;
  conversationTitle: string | null;
  chatbot: string | null;
  question: string;
  answer: string;
  comment: string;
  correctedAnswer: string | null;
  status: 'open' | 'resolved';
  createdBy: string;
  resolvedBy: string | null;
  resolvedAt: string | null;
  resolutionNote: string | null;
  createdAt: string;
}

type Filter = 'open' | 'resolved' | 'all';

function formatTimestamp(iso: string | null): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

const sectionLabel = 'text-[10px] font-semibold uppercase tracking-wider mb-1';

function ReviewCard({
  review,
  busy,
  onResolve,
  onReopen,
  onDelete,
}: {
  review: Review;
  busy: boolean;
  onResolve: (note: string) => void;
  onReopen: () => void;
  onDelete: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [note, setNote] = useState('');
  const open = review.status === 'open';
  const longAnswer = review.answer.length > 420;

  return (
    <article className="bg-white rounded-xl border shadow-sm overflow-hidden" style={{ borderColor: '#e6e6e6' }}>
      <div className="px-5 py-4">
        {/* Status line */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span
            className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full"
            style={{
              background: open ? 'rgba(148, 111, 10, 0.12)' : 'rgba(34, 139, 34, 0.1)',
              color: open ? '#946f0a' : '#228b22',
            }}
          >
            {open ? <Flag size={10} /> : <CheckCircle2 size={10} />}
            {open ? 'Open' : 'Resolved'}
          </span>
          <span className="text-[12px] flex items-center gap-1" style={{ color: '#666' }}>
            <Clock size={11} />
            {formatTimestamp(review.createdAt)}
          </span>
          {review.chatbot && <ChatbotBadge chatbot={review.chatbot} />}
          <span className="text-[12px]" style={{ color: '#999' }}>· flagged by {review.createdBy}</span>
          <div className="flex-1" />
          {review.conversationId ? (
            <Link
              href={`/conversations?id=${review.conversationId}`}
              className="inline-flex items-center gap-1 text-[12px] font-medium hover:underline"
              style={{ color: '#946f0a' }}
            >
              <ExternalLink size={11} />
              <span className="max-w-[220px] truncate">{review.conversationTitle || 'Open conversation'}</span>
            </Link>
          ) : (
            <span className="text-[12px] italic" style={{ color: '#999' }}>Chat deleted by visitor</span>
          )}
        </div>

        {/* Question and answer */}
        <div className="mt-3 grid gap-3">
          {review.question && (
            <div>
              <p className={sectionLabel} style={{ color: '#999' }}>Student asked</p>
              <p
                className="rounded-lg px-3.5 py-2.5 text-[13px] leading-relaxed whitespace-pre-wrap"
                style={{ background: '#f6f6f8', borderLeft: '3px solid #c4c4c4', color: '#141414' }}
              >
                {review.question}
              </p>
            </div>
          )}
          <div>
            <p className={sectionLabel} style={{ color: '#999' }}>Assistant answered</p>
            <div
              className="rounded-lg px-3.5 py-2.5 text-[13px] leading-relaxed"
              style={{ background: 'rgba(186, 12, 47, 0.04)', borderLeft: '3px solid #ba0c2f', color: '#141414' }}
            >
              <div className={`prose prose-sm max-w-none prose-p:my-1.5 prose-ul:my-1.5 prose-ol:my-1.5 prose-li:my-0.5 ${longAnswer && !expanded ? 'max-h-32 overflow-hidden' : ''}`}>
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{review.answer}</ReactMarkdown>
              </div>
              {longAnswer && (
                <button
                  onClick={() => setExpanded((v) => !v)}
                  className="mt-1 text-[12px] font-medium hover:underline cursor-pointer"
                  style={{ color: '#ba0c2f' }}
                >
                  {expanded ? 'Show less' : 'Show full answer'}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Reviewer's verdict */}
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border px-3.5 py-2.5" style={{ borderColor: 'rgba(148, 111, 10, 0.35)', background: 'rgba(148, 111, 10, 0.05)' }}>
            <p className={sectionLabel} style={{ color: '#946f0a' }}>What&apos;s wrong</p>
            <p className="text-[13px] whitespace-pre-wrap" style={{ color: '#141414' }}>{review.comment}</p>
          </div>
          <div className="rounded-lg border px-3.5 py-2.5" style={{ borderColor: 'rgba(34, 139, 34, 0.3)', background: 'rgba(34, 139, 34, 0.04)' }}>
            <p className={sectionLabel} style={{ color: '#228b22' }}>Correct answer</p>
            {review.correctedAnswer ? (
              <p className="text-[13px] whitespace-pre-wrap" style={{ color: '#141414' }}>{review.correctedAnswer}</p>
            ) : (
              <p className="text-[13px] italic" style={{ color: '#999' }}>Not given</p>
            )}
          </div>
        </div>

        {!open && (
          <p className="mt-3 text-[12px]" style={{ color: '#666' }}>
            Resolved{review.resolvedBy ? ` by ${review.resolvedBy}` : ''}
            {review.resolvedAt ? ` · ${formatTimestamp(review.resolvedAt)}` : ''}
            {review.resolutionNote && <> — <span style={{ color: '#141414' }}>{review.resolutionNote}</span></>}
          </p>
        )}

        {/* Actions */}
        {resolving ? (
          <div className="mt-3 pt-3 border-t space-y-2" style={{ borderColor: '#f0f0f0' }}>
            <label htmlFor={`resolve-note-${review.id}`} className="block text-[11px] font-semibold uppercase tracking-wider" style={{ color: '#666' }}>
              What was done? <span className="normal-case font-normal tracking-normal">(optional)</span>
            </label>
            <input
              id={`resolve-note-${review.id}`}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              autoFocus
              placeholder="e.g. Checked with Admissions; bot instructions updated"
              className="w-full rounded-lg border px-3 py-2 text-[13px] outline-none"
              style={{ borderColor: '#e6e6e6', color: '#141414' }}
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => { setResolving(false); setNote(''); }}
                className="px-3 py-1.5 rounded-lg border bg-white text-[13px] font-medium hover:bg-gray-50 cursor-pointer"
                style={{ borderColor: '#e6e6e6', color: '#444' }}
              >
                Cancel
              </button>
              <button
                onClick={() => onResolve(note)}
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-white text-[13px] font-medium cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                style={{ background: '#228b22' }}
              >
                <CheckCircle2 size={14} />
                {busy ? 'Saving…' : 'Mark resolved'}
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-3 pt-3 border-t flex items-center gap-2" style={{ borderColor: '#f0f0f0' }}>
            {open ? (
              <button
                onClick={() => setResolving(true)}
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[13px] font-medium border transition-colors hover:bg-gray-50 cursor-pointer disabled:opacity-40"
                style={{ borderColor: '#e6e6e6', color: '#228b22' }}
              >
                <CheckCircle2 size={14} /> Resolve
              </button>
            ) : (
              <button
                onClick={onReopen}
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[13px] font-medium border transition-colors hover:bg-gray-50 cursor-pointer disabled:opacity-40"
                style={{ borderColor: '#e6e6e6', color: '#444' }}
              >
                <RotateCcw size={14} /> Reopen
              </button>
            )}
            <div className="flex-1" />
            <button
              onClick={onDelete}
              disabled={busy}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[12px] font-medium transition-colors hover:bg-gray-50 cursor-pointer disabled:opacity-40"
              style={{ color: '#999' }}
              title="Delete this review"
            >
              <Trash2 size={13} /> Delete
            </button>
          </div>
        )}
      </div>
    </article>
  );
}

export default function ReviewsPage() {
  const [filter, setFilter] = useState<Filter>('open');
  // '' = every chatbot; otherwise one chatbot id.
  const [chatbot, setChatbot] = useState('');
  const [reviews, setReviews] = useState<Review[] | null>(null);
  const [counts, setCounts] = useState({ open: 0, resolved: 0 });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadReviews = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const sp = new URLSearchParams();
      if (filter !== 'all') sp.set('status', filter);
      if (chatbot) sp.set('chatbot', chatbot);
      const res = await fetch(`/api/admin/reviews?${sp.toString()}`);
      if (!res.ok) throw new Error(`Failed: ${res.status}`);
      const data: { reviews: Review[]; counts: { open: number; resolved: number } } = await res.json();
      setReviews(data.reviews);
      setCounts(data.counts);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load reviews');
      setReviews([]);
    } finally {
      setLoading(false);
    }
  }, [filter, chatbot]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load on mount and on filter change
    loadReviews();
  }, [loadReviews]);

  async function act(id: string, init: RequestInit, failMessage: string) {
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/reviews/${id}`, init);
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Failed: ${res.status}`);
      }
      await loadReviews();
    } catch (e) {
      alert(e instanceof Error ? e.message : failMessage);
    } finally {
      setBusyId(null);
    }
  }

  const patch = (id: string, body: object) =>
    act(id, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, 'Failed to update review');

  function remove(id: string) {
    if (!confirm('Delete this review? It moves to Trash, where you can restore it.')) return;
    act(id, { method: 'DELETE' }, 'Failed to delete review');
  }

  return (
    <div className="min-h-dvh" style={{ background: '#f6f6f8' }}>
      <header className="px-4 sm:px-6 py-4 shadow-sm" style={{ background: '#ba0c2f' }}>
        <div className="max-w-5xl mx-auto flex items-center gap-3">
          <Image
            src="/logo.png"
            alt="BYU–Hawaii"
            width={140}
            height={36}
            className="h-8 w-auto brightness-0 invert"
            priority
          />
          <div className="flex-1 min-w-0">
            <h1 className="text-[17px] sm:text-lg font-semibold text-white tracking-wide leading-tight">
              Answer Reviews
            </h1>
            <p className="text-[11px] sm:text-xs text-white/70 mt-0.5">
              Bot answers flagged as wrong or incomplete, with the correct answer
            </p>
          </div>
          <button
            onClick={loadReviews}
            className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[13px] font-medium text-white/90 hover:text-white border border-white/20 hover:bg-white/10 transition-colors cursor-pointer"
            title="Refresh"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <AdminMenu />
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-5">
        <div className="bg-white rounded-xl border shadow-sm p-4 flex flex-col sm:flex-row sm:items-center gap-3" style={{ borderColor: '#e6e6e6' }}>
          <div className="flex gap-1 p-1 rounded-lg w-fit" style={{ background: '#eceef2' }}>
            {(['open', 'resolved', 'all'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`px-3 py-1.5 rounded-md text-[13px] font-medium capitalize transition-colors cursor-pointer ${
                  filter === f ? 'bg-white shadow-sm' : 'text-gray-600 hover:text-gray-900'
                }`}
                style={filter === f ? { color: '#ba0c2f' } : {}}
              >
                {f}
                {f !== 'all' && counts[f] > 0 && (
                  <span
                    className="ml-1.5 inline-flex items-center justify-center text-[10px] font-semibold rounded-full px-1.5"
                    style={{ background: f === 'open' ? '#ba0c2f' : '#c4c4c4', color: 'white', minWidth: '1.1rem' }}
                  >
                    {counts[f]}
                  </span>
                )}
              </button>
            ))}
          </div>
          <ChatbotSelect id="reviews-chatbot" value={chatbot} onChange={setChatbot} />
          <p className="text-[12px] sm:ml-auto" style={{ color: '#666' }}>
            Flag an answer from <Link href="/conversations" className="font-medium hover:underline" style={{ color: '#946f0a' }}>Conversations</Link> with &ldquo;Review this answer&rdquo;.
          </p>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-800 rounded-lg px-4 py-3 text-sm">
            {error}
          </div>
        )}

        {reviews && reviews.length === 0 && !loading && (
          <div className="bg-white rounded-xl border shadow-sm p-10 text-center" style={{ borderColor: '#e6e6e6' }}>
            <ClipboardCheck size={32} className="mx-auto mb-3 text-gray-300" />
            <p className="text-sm font-medium" style={{ color: '#141414' }}>
              No {filter === 'all' ? '' : filter} reviews
            </p>
            <p className="text-xs mt-1" style={{ color: '#666' }}>
              {filter === 'open' ? 'Every flagged answer has been dealt with.' : 'Flagged answers will appear here.'}
            </p>
          </div>
        )}

        {reviews?.map((r) => (
          <ReviewCard
            key={r.id}
            review={r}
            busy={busyId === r.id}
            onResolve={(note) => patch(r.id, { status: 'resolved', note })}
            onReopen={() => patch(r.id, { status: 'open' })}
            onDelete={() => remove(r.id)}
          />
        ))}
      </main>
    </div>
  );
}
