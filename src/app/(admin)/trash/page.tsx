'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Bookmark, RotateCcw, Trash2 } from 'lucide-react';
import AdminPageHeader, { formatTimestamp } from '@/components/admin/AdminPageHeader';
import ChatbotBadge from '@/components/admin/ChatbotBadge';
import { TRASH_KINDS, TRASH_TYPE_LABELS, TRASH_TYPE_ORDER, type TrashKind, type TrashType } from '@/lib/trash-kinds';

interface TrashedConversation {
  id: string;
  title: string;
  createdAt: string;
  deletedAt: string;
  deletedBy: string | null;
  flagged: boolean;
  chatbot: string;
  messageCount: number;
}

interface TrashedItem {
  id: number;
  kind: TrashKind;
  label: string;
  chatbot: string | null;
  deletedAt: string;
  deletedBy: string | null;
}

/** One row on the page, whatever its type. */
interface Entry {
  key: string;
  type: TrashType;
  id: string;
  title: string;
  chatbot: string | null;
  deletedAt: string;
  deletedBy: string | null;
  flagged?: boolean;
  messageCount?: number;
}

const TYPE_COLORS: Record<TrashType, { bg: string; fg: string }> = {
  conversation: { bg: '#eef2ff', fg: '#3730a3' },
  review: { bg: '#fef3c7', fg: '#92400e' },
  feedback: { bg: '#fce7f3', fg: '#9d174d' },
  country: { bg: '#dcfce7', fg: '#166534' },
  admin: { bg: '#fee2e2', fg: '#991b1b' },
  invite: { bg: '#e0f2fe', fg: '#075985' },
};

function TypeBadge({ type }: { type: TrashType }) {
  const c = TYPE_COLORS[type];
  return (
    <span
      className="shrink-0 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wide"
      style={{ background: c.bg, color: c.fg }}
    >
      {TRASH_TYPE_LABELS[type]}
    </span>
  );
}

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

export default function TrashPage() {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [filter, setFilter] = useState<TrashType | 'all'>('all');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/trash', { cache: 'no-store' });
      if (!res.ok) throw new Error(`Failed: ${res.status}`);
      const data: { conversations: TrashedConversation[]; items?: TrashedItem[] } = await res.json();
      const list: Entry[] = [
        ...data.conversations.map((c) => ({
          key: `conversation:${c.id}`,
          type: 'conversation' as const,
          id: c.id,
          title: c.title,
          chatbot: c.chatbot,
          deletedAt: c.deletedAt,
          deletedBy: c.deletedBy,
          flagged: c.flagged,
          messageCount: c.messageCount,
        })),
        ...(data.items ?? []).map((i) => ({
          key: `item:${i.id}`,
          type: i.kind,
          id: String(i.id),
          title: i.label || TRASH_TYPE_LABELS[i.kind],
          chatbot: i.chatbot,
          deletedAt: i.deletedAt,
          deletedBy: i.deletedBy,
        })),
      ];
      list.sort((a, b) => new Date(b.deletedAt).getTime() - new Date(a.deletedAt).getTime());
      setEntries(list);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load the trash');
      setEntries([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial load, same pattern as the other admin pages
    load();
  }, [load]);

  const counts = useMemo(() => {
    const c: Partial<Record<TrashType, number>> = {};
    for (const e of entries ?? []) c[e.type] = (c[e.type] ?? 0) + 1;
    return c;
  }, [entries]);

  const shown = entries?.filter((e) => filter === 'all' || e.type === filter) ?? null;
  const typesPresent = TRASH_TYPE_ORDER.filter((t) => counts[t]);

  function endpoint(e: Entry) {
    return e.type === 'conversation' ? `/api/admin/conversations/${e.id}` : `/api/admin/trash/${e.id}`;
  }

  async function run(e: Entry, init: RequestInit, done: string) {
    setBusyKey(e.key);
    setNotice(null);
    try {
      const res = await fetch(endpoint(e), init);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Failed: ${res.status}`);
      setEntries((list) => list?.filter((x) => x.key !== e.key) ?? list);
      setNotice(done);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setBusyKey(null);
    }
  }

  function restore(e: Entry) {
    const where = e.type === 'conversation' ? 'Conversations' : TRASH_KINDS[e.type].from;
    run(
      e,
      { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'restore' }) },
      `${TRASH_TYPE_LABELS[e.type]} restored. It's back in ${where}.`
    );
  }

  function deleteForever(e: Entry) {
    const what =
      e.type === 'conversation'
        ? `the conversation "${e.title}" and its ${plural(e.messageCount ?? 0, 'message')}`
        : `this ${TRASH_TYPE_LABELS[e.type].toLowerCase()} (${e.title})`;
    if (!window.confirm(`Permanently delete ${what}? This cannot be undone.`)) return;
    run(e, { method: 'DELETE' }, `${TRASH_TYPE_LABELS[e.type]} deleted for good.`);
  }

  return (
    <div className="min-h-dvh" style={{ background: '#f6f6f8' }}>
      <AdminPageHeader
        title="Trash"
        subtitle="Everything deleted in the admin panel. Restore it or delete it for good."
        onRefresh={load}
        loading={loading}
      />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6">
        {error && (
          <div className="mb-4 bg-red-50 border border-red-200 text-red-800 rounded-lg px-4 py-3 text-sm">{error}</div>
        )}
        {notice && (
          <div className="mb-4 bg-green-50 border border-green-200 text-green-800 rounded-lg px-4 py-3 text-sm" role="status">
            {notice}
          </div>
        )}

        {entries && entries.length > 0 && (
          <>
            <div className="mb-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by type">
              {(['all', ...typesPresent] as const).map((t) => {
                const active = filter === t;
                const n = t === 'all' ? entries.length : counts[t] ?? 0;
                return (
                  <button
                    key={t}
                    onClick={() => setFilter(t)}
                    aria-pressed={active}
                    className="px-2.5 py-1 rounded-full border text-[12px] font-medium cursor-pointer transition-colors"
                    style={
                      active
                        ? { background: '#141414', borderColor: '#141414', color: '#fff' }
                        : { background: '#fff', borderColor: '#e6e6e6', color: '#444' }
                    }
                  >
                    {t === 'all' ? 'All' : TRASH_TYPE_LABELS[t]} <span style={{ opacity: 0.7 }}>{n}</span>
                  </button>
                );
              })}
            </div>
            <p className="mb-3 text-[12px]" style={{ color: '#666' }}>
              Items in the trash are out of use: students can&apos;t see trashed conversations, the bot doesn&apos;t use
              trashed country criteria, and removed admin accounts can&apos;t sign in until restored.
            </p>
          </>
        )}

        {entries && entries.length === 0 && !loading && (
          <div className="bg-white rounded-xl border shadow-sm p-8 text-center" style={{ borderColor: '#e6e6e6' }}>
            <Trash2 size={28} className="mx-auto mb-2 text-gray-300" />
            <p className="text-sm font-medium" style={{ color: '#141414' }}>The trash is empty</p>
            <p className="text-xs mt-1" style={{ color: '#666' }}>
              Anything you delete in the admin panel lands here first: conversations, answer reviews, answer
              feedback, country criteria, admin accounts and invite links.{' '}
              <Link href="/conversations" className="font-medium hover:underline" style={{ color: '#ba0c2f' }}>
                Go to Conversations
              </Link>
            </p>
          </div>
        )}

        {!entries && loading && (
          <p className="text-center py-16 text-sm" style={{ color: '#999' }}>
            Loading trash…
          </p>
        )}

        <div className="space-y-2">
          {shown?.map((e) => (
            <div
              key={e.key}
              className="bg-white rounded-xl border shadow-sm px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-3"
              style={{ borderColor: '#e6e6e6' }}
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <TypeBadge type={e.type} />
                  {e.flagged && <Bookmark size={12} fill="currentColor" style={{ color: '#ba0c2f' }} aria-label="Flagged" />}
                  {e.type === 'conversation' ? (
                    <Link
                      href={`/conversations?id=${e.id}`}
                      className="text-[14px] font-semibold truncate hover:underline"
                      style={{ color: '#141414' }}
                    >
                      {e.title}
                    </Link>
                  ) : (
                    <span className="text-[14px] font-semibold truncate" style={{ color: '#141414' }} title={e.title}>
                      {e.title}
                    </span>
                  )}
                </div>
                <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]" style={{ color: '#999' }}>
                  {e.chatbot && <ChatbotBadge chatbot={e.chatbot} />}
                  {e.type === 'conversation'
                    ? `${plural(e.messageCount ?? 0, 'message')} · `
                    : `From ${TRASH_KINDS[e.type].from} · `}
                  Moved to trash {formatTimestamp(e.deletedAt)}
                  {e.deletedBy ? ` by ${e.deletedBy}` : ''}
                </p>
              </div>
              <div className="shrink-0 flex items-center gap-1.5">
                <button
                  onClick={() => restore(e)}
                  disabled={busyKey === e.key}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border bg-white text-[13px] font-medium transition-colors hover:bg-gray-50 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  style={{ borderColor: '#e6e6e6', color: '#141414' }}
                >
                  <RotateCcw size={13} /> Restore
                </button>
                <button
                  onClick={() => deleteForever(e)}
                  disabled={busyKey === e.key}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-white text-[13px] font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  style={{ background: '#ba0c2f' }}
                  onMouseEnter={(ev) => { if (!ev.currentTarget.disabled) ev.currentTarget.style.background = '#9e1b34'; }}
                  onMouseLeave={(ev) => { ev.currentTarget.style.background = '#ba0c2f'; }}
                >
                  <Trash2 size={13} /> Delete forever
                </button>
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
