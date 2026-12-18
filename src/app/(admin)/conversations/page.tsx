'use client';

import { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import Link from 'next/link';
import {
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Flag,
  MessagesSquare,
  RefreshCw,
  Download,
  FileSearch,
  Search,
  ThumbsDown,
  ThumbsUp,
  Trash2,
} from 'lucide-react';
import AdminMenu from '@/components/AdminMenu';
import ChatbotBadge from '@/components/admin/ChatbotBadge';

interface ConversationSummary {
  id: string;
  title: string;
  createdAt: string;
  lastMessageAt: string | null;
  messageCount: number;
  thumbsUp: number;
  thumbsDown: number;
  openReviews: number;
  flagged: boolean;
  chatbot: string;
}

interface ChatbotCategory {
  id: string;
  label: string;
  count: number;
}

interface Review {
  id: string;
  comment: string;
  correctedAnswer: string | null;
  status: 'open' | 'resolved';
  createdBy: string;
  resolvedBy: string | null;
  resolutionNote: string | null;
  createdAt: string;
}

interface TranscriptMessage {
  id: number;
  role: string;
  content: string;
  createdAt: string;
  sources: Array<{ url: string; title: string }>;
  feedback: { rating: string; comment: string | null } | null;
  reviews: Review[];
}

interface Transcript {
  id: string;
  title: string;
  createdAt: string;
  flagged: boolean;
  chatbot: string;
  deletedAt: string | null;
  messages: TranscriptMessage[];
}

interface ConversationsResponse {
  conversations: ConversationSummary[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  chatbots: ChatbotCategory[];
}

const PAGE_SIZE = 10;

function formatTimestamp(iso: string | null): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

const fieldClass =
  'w-full rounded-lg border px-3 py-2 text-[13px] outline-none transition-colors resize-y bg-white';

// Form for flagging one assistant answer. Saves to /api/admin/reviews, which
// also puts it on the /reviews list.
function ReviewForm({
  messageId,
  onSaved,
  onCancel,
}: {
  messageId: number;
  onSaved: (review: Review) => void;
  onCancel: () => void;
}) {
  const [comment, setComment] = useState('');
  const [correctedAnswer, setCorrectedAnswer] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (!comment.trim()) {
      setError('Please say what is wrong with the answer.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messageId, comment, correctedAnswer }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Failed: ${res.status}`);
      onSaved(data as Review);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save review');
    } finally {
      setSaving(false);
    }
  }

  const focusOn = (e: React.FocusEvent<HTMLTextAreaElement>) => { e.currentTarget.style.borderColor = '#ba0c2f'; };
  const focusOff = (e: React.FocusEvent<HTMLTextAreaElement>) => { e.currentTarget.style.borderColor = '#e6e6e6'; };

  return (
    <div className="mt-2 rounded-lg border p-3 space-y-2.5" style={{ borderColor: '#e6e6e6', background: '#fafafb' }}>
      <div>
        <label htmlFor={`review-comment-${messageId}`} className="block text-[11px] font-semibold uppercase tracking-wider mb-1" style={{ color: '#666' }}>
          What&apos;s wrong with this answer?
        </label>
        <textarea
          id={`review-comment-${messageId}`}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          rows={2}
          autoFocus
          placeholder="e.g. Students can still send TOEFL or IELTS scores after the ELAT registration closes."
          className={fieldClass}
          style={{ borderColor: '#e6e6e6', color: '#141414' }}
          onFocus={focusOn}
          onBlur={focusOff}
        />
      </div>
      <div>
        <label htmlFor={`review-correct-${messageId}`} className="block text-[11px] font-semibold uppercase tracking-wider mb-1" style={{ color: '#666' }}>
          Correct answer <span className="normal-case font-normal tracking-normal">(optional)</span>
        </label>
        <textarea
          id={`review-correct-${messageId}`}
          value={correctedAnswer}
          onChange={(e) => setCorrectedAnswer(e.target.value)}
          rows={3}
          placeholder="What the assistant should have said."
          className={fieldClass}
          style={{ borderColor: '#e6e6e6', color: '#141414' }}
          onFocus={focusOn}
          onBlur={focusOff}
        />
      </div>
      {error && <p className="text-[12px]" style={{ color: '#ba0c2f' }}>{error}</p>}
      <div className="flex justify-end gap-2">
        <button
          onClick={onCancel}
          className="px-3 py-1.5 rounded-lg border bg-white text-[13px] font-medium hover:bg-gray-50 cursor-pointer"
          style={{ borderColor: '#e6e6e6', color: '#444' }}
        >
          Cancel
        </button>
        <button
          onClick={save}
          disabled={saving || !comment.trim()}
          className="px-3 py-1.5 rounded-lg text-white text-[13px] font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          style={{ background: '#ba0c2f' }}
          onMouseEnter={(e) => { if (!e.currentTarget.disabled) e.currentTarget.style.background = '#9e1b34'; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = '#ba0c2f'; }}
        >
          {saving ? 'Saving…' : 'Send to review list'}
        </button>
      </div>
    </div>
  );
}

// One saved review, shown under the answer it is about.
function ReviewNote({ review }: { review: Review }) {
  const open = review.status === 'open';
  return (
    <div className="mt-2 rounded-lg border px-3 py-2.5 text-[12.5px]" style={{ borderColor: open ? 'rgba(148, 111, 10, 0.35)' : 'rgba(34, 139, 34, 0.3)', background: open ? 'rgba(148, 111, 10, 0.05)' : 'rgba(34, 139, 34, 0.04)' }}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mb-1">
        <span
          className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full"
          style={{ background: open ? 'rgba(148, 111, 10, 0.12)' : 'rgba(34, 139, 34, 0.1)', color: open ? '#946f0a' : '#228b22' }}
        >
          {open ? <Flag size={10} /> : <CheckCircle2 size={10} />}
          {open ? 'In review' : 'Resolved'}
        </span>
        <span style={{ color: '#999' }}>{review.createdBy} · {formatTimestamp(review.createdAt)}</span>
      </div>
      <p className="whitespace-pre-wrap" style={{ color: '#141414' }}>{review.comment}</p>
      {review.correctedAnswer && (
        <div className="mt-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: '#666' }}>Correct answer</span>
          <p className="whitespace-pre-wrap" style={{ color: '#444' }}>{review.correctedAnswer}</p>
        </div>
      )}
      {!open && review.resolutionNote && (
        <p className="mt-1.5" style={{ color: '#666' }}>
          <span className="font-medium">Resolved{review.resolvedBy ? ` by ${review.resolvedBy}` : ''}:</span> {review.resolutionNote}
        </p>
      )}
    </div>
  );
}

export default function ConversationsPage() {
  const [conversations, setConversations] = useState<ConversationSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState('');
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  // '' = every chatbot; otherwise one chatbot id (src/lib/chatbots.ts).
  const [chatbot, setChatbot] = useState('');
  const [categories, setCategories] = useState<ChatbotCategory[]>([]);
  const [actionBusy, setActionBusy] = useState(false);

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<Transcript | null>(null);
  const [transcriptLoading, setTranscriptLoading] = useState(false);
  const [reviewingId, setReviewingId] = useState<number | null>(null);

  const loadConversations = useCallback(async (q: string, p: number, flagged: boolean, bot: string) => {
    setLoading(true);
    setError(null);
    try {
      const sp = new URLSearchParams();
      if (q.trim()) sp.set('q', q.trim());
      if (flagged) sp.set('flagged', '1');
      if (bot) sp.set('chatbot', bot);
      sp.set('page', String(p));
      sp.set('pageSize', String(PAGE_SIZE));
      const res = await fetch(`/api/admin/conversations?${sp.toString()}`);
      if (!res.ok) throw new Error(`Failed: ${res.status}`);
      const data: ConversationsResponse = await res.json();
      setConversations(data.conversations);
      setTotalPages(data.totalPages);
      setTotal(data.total);
      setCategories(data.chatbots ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load conversations');
      setConversations([]);
      setTotalPages(1);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, []);

  // Reset to the first page whenever the search query, flag filter or chatbot changes.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load/reset on change, same pattern as the chat page
    setPage(1);
  }, [query, flaggedOnly, chatbot]);

  // Load conversations on mount and whenever the page, filters or (debounced) query changes.
  useEffect(() => {
    const t = setTimeout(() => loadConversations(query, page, flaggedOnly, chatbot), 300);
    return () => clearTimeout(t);
  }, [query, page, flaggedOnly, chatbot, loadConversations]);

  // CSV of every conversation matching the current search and filter.
  const exportHref = (() => {
    const sp = new URLSearchParams({ format: 'csv' });
    if (query.trim()) sp.set('q', query.trim());
    if (flaggedOnly) sp.set('flagged', '1');
    if (chatbot) sp.set('chatbot', chatbot);
    return `/api/admin/conversations?${sp.toString()}`;
  })();

  // Flag / unflag the open conversation, or move it to the trash.
  const runAction = useCallback(async (action: 'flag' | 'unflag' | 'trash') => {
    if (!selectedId) return;
    if (action === 'trash' && !window.confirm('Move this conversation to the trash? The student will no longer see it. You can restore it from Trash.')) {
      return;
    }
    setActionBusy(true);
    try {
      const res = await fetch(`/api/admin/conversations/${selectedId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Failed: ${res.status}`);
      if (action === 'trash') {
        setSelectedId(null);
        setTranscript(null);
        await loadConversations(query, page, flaggedOnly, chatbot);
      } else {
        const flagged = action === 'flag';
        setTranscript((t) => t && { ...t, flagged });
        if (flaggedOnly && !flagged) {
          await loadConversations(query, page, flaggedOnly, chatbot);
        } else {
          setConversations((list) => list?.map((c) => (c.id === selectedId ? { ...c, flagged } : c)) ?? list);
        }
      }
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Action failed');
    } finally {
      setActionBusy(false);
    }
  }, [selectedId, query, page, flaggedOnly, chatbot, loadConversations]);

  const openConversation = useCallback(async (id: string) => {
    setSelectedId(id);
    setReviewingId(null);
    setTranscript(null);
    setTranscriptLoading(true);
    try {
      const res = await fetch(`/api/admin/conversations/${id}`);
      if (!res.ok) throw new Error(`Failed: ${res.status}`);
      setTranscript(await res.json());
    } catch {
      setTranscript(null);
    } finally {
      setTranscriptLoading(false);
    }
  }, []);

  // Show a just-saved review under its answer and bump the list badge.
  const addReview = useCallback((messageId: number, review: Review) => {
    setReviewingId(null);
    setTranscript((t) => t && {
      ...t,
      messages: t.messages.map((m) => (m.id === messageId ? { ...m, reviews: [...m.reviews, review] } : m)),
    });
    setConversations((list) => list?.map((c) => (c.id === selectedId ? { ...c, openReviews: c.openReviews + 1 } : c)) ?? list);
  }, [selectedId]);

  // Deep link: /conversations?id=<uuid> (e.g. from a Monitoring thumbs-down
  // row) opens that transcript straight away, even if it isn't on page 1.
  // Read from window.location rather than useSearchParams to avoid wrapping
  // the whole page in a Suspense boundary.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('id');
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (id) openConversation(id);
  }, [openConversation]);

  return (
    <div className="min-h-dvh" style={{ background: '#f6f6f8' }}>
      <header className="px-4 sm:px-6 py-4 shadow-sm" style={{ background: '#ba0c2f' }}>
        <div className="max-w-6xl mx-auto flex items-center gap-3">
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
              Conversations
            </h1>
            <p className="text-[11px] sm:text-xs text-white/70 mt-0.5">
              Read visitor chats and flag answers that need correcting
            </p>
          </div>
          <button
            onClick={() => loadConversations(query, page, flaggedOnly, chatbot)}
            className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[13px] font-medium text-white/90 hover:text-white border border-white/20 hover:bg-white/10 transition-colors cursor-pointer"
            title="Refresh"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <AdminMenu />
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6">
        {error && (
          <div className="mb-4 bg-red-50 border border-red-200 text-red-800 rounded-lg px-4 py-3 text-sm">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-5">
          {/* ─── List pane ─── */}
          <section className={`${selectedId ? 'hidden lg:block' : 'block'}`}>
            <label htmlFor="chatbot-filter" className="block text-[11px] font-semibold uppercase tracking-wider mb-1" style={{ color: '#666' }}>
              Chatbot
            </label>
            <select
              id="chatbot-filter"
              value={chatbot}
              onChange={(e) => setChatbot(e.target.value)}
              className="w-full mb-3 rounded-lg border px-3 py-2 text-[14px] outline-none transition-colors bg-white cursor-pointer"
              style={{ borderColor: '#e6e6e6', color: '#141414' }}
              onFocus={(e) => { e.currentTarget.style.borderColor = '#ba0c2f'; }}
              onBlur={(e) => { e.currentTarget.style.borderColor = '#e6e6e6'; }}
            >
              <option value="">All chatbots ({categories.reduce((n, c) => n + c.count, 0)})</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.label} ({c.count})</option>
              ))}
            </select>

            <div className="relative mb-3">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: '#999' }} />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by title…"
                className="w-full rounded-lg border pl-9 pr-3 py-2 text-[14px] outline-none transition-colors bg-white"
                style={{ borderColor: '#e6e6e6', color: '#141414' }}
                onFocus={(e) => { e.currentTarget.style.borderColor = '#ba0c2f'; }}
                onBlur={(e) => { e.currentTarget.style.borderColor = '#e6e6e6'; }}
              />
            </div>

            <div className="flex items-center gap-1.5 mb-3">
              <button
                onClick={() => setFlaggedOnly((v) => !v)}
                aria-pressed={flaggedOnly}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[13px] font-medium border transition-colors cursor-pointer"
                style={{
                  background: flaggedOnly ? '#ba0c2f' : 'white',
                  color: flaggedOnly ? 'white' : '#141414',
                  borderColor: flaggedOnly ? '#ba0c2f' : '#e6e6e6',
                }}
              >
                <Bookmark size={13} /> Flagged only
              </button>
              <a
                href={exportHref}
                className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border bg-white text-[13px] font-medium transition-colors hover:bg-gray-50 no-underline"
                style={{ borderColor: '#e6e6e6', color: '#141414' }}
                title="Download the conversations that match this search as a CSV file"
              >
                <Download size={13} /> Export CSV
              </a>
            </div>

            {conversations && conversations.length === 0 && !loading && (
              <div className="bg-white rounded-xl border shadow-sm p-8 text-center" style={{ borderColor: '#e6e6e6' }}>
                <MessagesSquare size={28} className="mx-auto mb-2 text-gray-300" />
                <p className="text-sm font-medium" style={{ color: '#141414' }}>No conversations</p>
                <p className="text-xs mt-1" style={{ color: '#666' }}>
                  {query ? 'Nothing matches your search.' : flaggedOnly ? 'No conversations are flagged.' : chatbot ? 'This chatbot has no conversations yet.' : 'Visitor chats will appear here.'}
                </p>
              </div>
            )}

            <div className="space-y-2">
              {conversations?.map((c) => {
                const active = c.id === selectedId;
                return (
                  <button
                    key={c.id}
                    onClick={() => openConversation(c.id)}
                    className="w-full text-left bg-white rounded-xl border shadow-sm px-4 py-3 transition-all hover:shadow-md cursor-pointer"
                    style={{ borderColor: active ? '#ba0c2f' : '#e6e6e6' }}
                  >
                    <div className="flex items-start gap-2">
                      <span className="flex-1 text-[14px] font-semibold leading-snug truncate" style={{ color: '#141414' }}>
                        {c.title}
                      </span>
                      <div className="shrink-0 flex items-center gap-1.5 text-[11px]">
                        {c.flagged && (
                          <span className="inline-flex items-center" style={{ color: '#ba0c2f' }} title="Flagged for follow-up">
                            <Bookmark size={11} fill="currentColor" />
                            <span className="sr-only">Flagged</span>
                          </span>
                        )}
                        {c.openReviews > 0 && (
                          <span className="inline-flex items-center gap-0.5" style={{ color: '#946f0a' }} title={`${c.openReviews} answer${c.openReviews === 1 ? '' : 's'} in review`}>
                            <Flag size={11} />{c.openReviews}
                          </span>
                        )}
                        {c.thumbsUp > 0 && (
                          <span className="inline-flex items-center gap-0.5" style={{ color: '#1f7a1f' }}>
                            <ThumbsUp size={11} />{c.thumbsUp}
                          </span>
                        )}
                        {c.thumbsDown > 0 && (
                          <span className="inline-flex items-center gap-0.5" style={{ color: '#ba0c2f' }}>
                            <ThumbsDown size={11} />{c.thumbsDown}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-[11px]" style={{ color: '#999' }}>
                      {!chatbot && <ChatbotBadge chatbot={c.chatbot} />}
                      <span>{c.messageCount} message{c.messageCount === 1 ? '' : 's'}</span>
                      <span>·</span>
                      <span className="truncate">{formatTimestamp(c.lastMessageAt)}</span>
                    </div>
                  </button>
                );
              })}
            </div>

            {conversations && conversations.length > 0 && totalPages > 1 && (
              <div className="mt-4 flex items-center justify-between gap-2">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1 || loading}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border bg-white text-[13px] font-medium transition-colors hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  style={{ borderColor: '#e6e6e6', color: '#141414' }}
                >
                  <ChevronLeft size={14} /> Prev
                </button>
                <span className="text-[12px]" style={{ color: '#666' }}>
                  Page {page} of {totalPages}
                  <span className="hidden sm:inline"> · {total} total</span>
                </span>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages || loading}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border bg-white text-[13px] font-medium transition-colors hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  style={{ borderColor: '#e6e6e6', color: '#141414' }}
                >
                  Next <ChevronRight size={14} />
                </button>
              </div>
            )}
          </section>

          {/* ─── Transcript pane ─── */}
          <section className={`${selectedId ? 'block' : 'hidden lg:block'}`}>
            {!selectedId ? (
              <div className="hidden lg:flex flex-col items-center justify-center h-full min-h-[300px] bg-white rounded-xl border shadow-sm text-center px-8" style={{ borderColor: '#e6e6e6' }}>
                <MessagesSquare size={32} className="mb-3 text-gray-300" />
                <p className="text-sm font-medium" style={{ color: '#141414' }}>Select a conversation</p>
                <p className="text-xs mt-1" style={{ color: '#666' }}>Pick a chat on the left to read its full transcript.</p>
              </div>
            ) : (
              <div className="bg-white rounded-xl border shadow-sm overflow-hidden" style={{ borderColor: '#e6e6e6' }}>
                <div className="px-5 py-3.5 border-b flex items-center gap-3" style={{ borderColor: '#f0f0f0' }}>
                  <button
                    onClick={() => { setSelectedId(null); setTranscript(null); }}
                    className="lg:hidden shrink-0 p-1 rounded-md hover:bg-gray-100 cursor-pointer"
                    style={{ color: '#666' }}
                    title="Back to list"
                  >
                    <ArrowLeft size={18} />
                  </button>
                  <div className="flex-1 min-w-0">
                    <h2 className="text-[15px] font-semibold truncate" style={{ color: '#141414' }}>
                      {transcript?.title ?? 'Loading…'}
                    </h2>
                    {transcript && (
                      <p className="flex flex-wrap items-center gap-1.5 text-[11px] mt-0.5" style={{ color: '#999' }}>
                        <ChatbotBadge chatbot={transcript.chatbot} />
                        Started {formatTimestamp(transcript.createdAt)} · {transcript.messages.length} messages
                      </p>
                    )}
                  </div>
                  {transcript && !transcript.deletedAt && (
                    <div className="shrink-0 flex items-center gap-1.5">
                      <button
                        onClick={() => runAction(transcript.flagged ? 'unflag' : 'flag')}
                        disabled={actionBusy}
                        aria-pressed={transcript.flagged}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        style={{
                          background: transcript.flagged ? 'rgba(186, 12, 47, 0.06)' : 'white',
                          color: transcript.flagged ? '#ba0c2f' : '#141414',
                          borderColor: transcript.flagged ? 'rgba(186, 12, 47, 0.35)' : '#e6e6e6',
                        }}
                        title={transcript.flagged ? 'Remove the flag' : 'Flag this conversation for follow-up'}
                      >
                        <Bookmark size={13} fill={transcript.flagged ? 'currentColor' : 'none'} />
                        <span className="hidden sm:inline">{transcript.flagged ? 'Flagged' : 'Flag'}</span>
                      </button>
                      <button
                        onClick={() => runAction('trash')}
                        disabled={actionBusy}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border bg-white text-[12px] font-medium transition-colors hover:bg-gray-50 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        style={{ borderColor: '#e6e6e6', color: '#141414' }}
                        title="Move to trash"
                      >
                        <Trash2 size={13} />
                        <span className="hidden sm:inline">Move to trash</span>
                      </button>
                    </div>
                  )}
                </div>

                {transcript?.deletedAt && (
                  <div className="px-5 py-2.5 border-b text-[12.5px] flex items-center gap-2" style={{ borderColor: '#f0f0f0', background: '#fafafb', color: '#444' }}>
                    <Trash2 size={13} style={{ color: '#999' }} />
                    <span className="flex-1">This conversation is in the trash.</span>
                    <Link href="/trash" className="font-medium hover:underline" style={{ color: '#ba0c2f' }}>
                      Open Trash →
                    </Link>
                  </div>
                )}

                <div className="px-5 py-4 space-y-4 max-h-[calc(100dvh-220px)] overflow-y-auto">
                  {transcriptLoading && (
                    <p className="text-sm text-center py-8" style={{ color: '#999' }}>Loading transcript…</p>
                  )}

                  {transcript?.messages.map((m) => (
                    <div key={m.id}>
                      <div className="text-[10px] font-semibold uppercase tracking-wider mb-1" style={{ color: '#999' }}>
                        {m.role === 'user' ? 'Student' : 'Assistant'} · {formatTimestamp(m.createdAt)}
                      </div>
                      <div
                        className="rounded-lg px-3.5 py-2.5 text-[13.5px] leading-relaxed"
                        style={{
                          background: m.role === 'user' ? '#f6f6f8' : 'rgba(186, 12, 47, 0.04)',
                          borderLeft: `3px solid ${m.role === 'user' ? '#c4c4c4' : '#ba0c2f'}`,
                          color: '#141414',
                        }}
                      >
                        {m.role === 'user' ? (
                          <p className="whitespace-pre-wrap">{m.content}</p>
                        ) : (
                          <div className="prose prose-sm max-w-none prose-p:my-1.5 prose-ul:my-1.5 prose-ol:my-1.5 prose-li:my-0.5">
                            <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown>
                          </div>
                        )}

                        {m.sources.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 mt-2 pt-2 border-t" style={{ borderColor: '#f0f0f0' }}>
                            {m.sources.map((s) => (
                              <a
                                key={s.url}
                                href={s.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium no-underline"
                                style={{ background: 'rgba(148, 111, 10, 0.08)', color: '#946f0a' }}
                              >
                                <ExternalLink size={10} />
                                <span className="max-w-[180px] truncate">{s.title || s.url}</span>
                              </a>
                            ))}
                          </div>
                        )}
                      </div>

                      {m.feedback && (
                        <div className="mt-1.5 flex items-start gap-1.5 text-[12px]">
                          {m.feedback.rating === 'up' ? (
                            <span className="inline-flex items-center gap-1 font-medium" style={{ color: '#1f7a1f' }}>
                              <ThumbsUp size={12} /> Helpful
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 font-medium" style={{ color: '#ba0c2f' }}>
                              <ThumbsDown size={12} /> Not helpful
                            </span>
                          )}
                          {m.feedback.comment && (
                            <span className="italic" style={{ color: '#666' }}>&ldquo;{m.feedback.comment}&rdquo;</span>
                          )}
                        </div>
                      )}

                      {m.role === 'assistant' && (
                        <>
                          {m.reviews.map((r) => <ReviewNote key={r.id} review={r} />)}
                          {reviewingId === m.id ? (
                            <ReviewForm
                              messageId={m.id}
                              onSaved={(r) => addReview(m.id, r)}
                              onCancel={() => setReviewingId(null)}
                            />
                          ) : (
                            <div className="mt-1.5 flex items-center gap-3">
                              <button
                                onClick={() => setReviewingId(m.id)}
                                className="inline-flex items-center gap-1 px-2 py-1 -ml-2 rounded-md text-[12px] font-medium transition-colors hover:bg-black/5 cursor-pointer"
                                style={{ color: '#666' }}
                              >
                                <Flag size={12} /> Review this answer
                              </button>
                              <Link
                                href={`/conversations/trace/${m.id}`}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[12px] font-medium transition-colors hover:bg-black/5"
                                style={{ color: '#666' }}
                                title="See what the assistant searched for and the information it was given"
                              >
                                <FileSearch size={12} /> How this was answered
                              </Link>
                              {m.reviews.length > 0 && (
                                <Link href="/reviews" className="text-[12px] font-medium hover:underline" style={{ color: '#946f0a' }}>
                                  Open review list →
                                </Link>
                              )}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  ))}

                  {transcript && transcript.messages.length === 0 && !transcriptLoading && (
                    <p className="text-sm text-center py-8" style={{ color: '#999' }}>This conversation has no messages.</p>
                  )}
                </div>
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
