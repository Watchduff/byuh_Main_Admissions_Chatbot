'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Bookmark, RotateCcw, Trash2 } from 'lucide-react';
import AdminPageHeader, { formatTimestamp } from '@/components/admin/AdminPageHeader';
import ChatbotBadge from '@/components/admin/ChatbotBadge';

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

export default function TrashPage() {
  const [items, setItems] = useState<TrashedConversation[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/trash', { cache: 'no-store' });
      if (!res.ok) throw new Error(`Failed: ${res.status}`);
      const data: { conversations: TrashedConversation[] } = await res.json();
      setItems(data.conversations);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load the trash');
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial load, same pattern as the other admin pages
    load();
  }, [load]);

  async function restore(c: TrashedConversation) {
    setBusyId(c.id);
    try {
      const res = await fetch(`/api/admin/conversations/${c.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'restore' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Failed: ${res.status}`);
      setItems((list) => list?.filter((x) => x.id !== c.id) ?? list);
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Restore failed');
    } finally {
      setBusyId(null);
    }
  }

  async function deleteForever(c: TrashedConversation) {
    if (!window.confirm(`Permanently delete "${c.title}" and its ${c.messageCount} messages? This cannot be undone.`)) return;
    setBusyId(c.id);
    try {
      const res = await fetch(`/api/admin/conversations/${c.id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Failed: ${res.status}`);
      setItems((list) => list?.filter((x) => x.id !== c.id) ?? list);
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Delete failed');
    } finally {
      setBusyId(null);
    }
  }

  const totalMessages = items?.reduce((s, c) => s + c.messageCount, 0) ?? 0;

  return (
    <div className="min-h-dvh" style={{ background: '#f6f6f8' }}>
      <AdminPageHeader
        title="Trash"
        subtitle="Conversations moved to the trash — restore them or delete them for good"
        onRefresh={load}
        loading={loading}
      />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6">
        {error && (
          <div className="mb-4 bg-red-50 border border-red-200 text-red-800 rounded-lg px-4 py-3 text-sm">{error}</div>
        )}

        {items && items.length > 0 && (
          <p className="mb-3 text-[12px]" style={{ color: '#666' }}>
            {items.length} conversation{items.length === 1 ? '' : 's'} · {totalMessages} message{totalMessages === 1 ? '' : 's'}.
            Students can&apos;t see conversations while they are in the trash.
          </p>
        )}

        {items && items.length === 0 && !loading && (
          <div className="bg-white rounded-xl border shadow-sm p-8 text-center" style={{ borderColor: '#e6e6e6' }}>
            <Trash2 size={28} className="mx-auto mb-2 text-gray-300" />
            <p className="text-sm font-medium" style={{ color: '#141414' }}>The trash is empty</p>
            <p className="text-xs mt-1" style={{ color: '#666' }}>
              Use &ldquo;Move to trash&rdquo; on a conversation in{' '}
              <Link href="/conversations" className="font-medium hover:underline" style={{ color: '#ba0c2f' }}>
                Conversations
              </Link>
              .
            </p>
          </div>
        )}

        {!items && loading && (
          <p className="text-center py-16 text-sm" style={{ color: '#999' }}>
            Loading trash…
          </p>
        )}

        <div className="space-y-2">
          {items?.map((c) => (
            <div
              key={c.id}
              className="bg-white rounded-xl border shadow-sm px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-3"
              style={{ borderColor: '#e6e6e6' }}
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  {c.flagged && <Bookmark size={12} fill="currentColor" style={{ color: '#ba0c2f' }} aria-label="Flagged" />}
                  <Link
                    href={`/conversations?id=${c.id}`}
                    className="text-[14px] font-semibold truncate hover:underline"
                    style={{ color: '#141414' }}
                  >
                    {c.title}
                  </Link>
                </div>
                <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]" style={{ color: '#999' }}>
                  <ChatbotBadge chatbot={c.chatbot} />
                  {c.messageCount} message{c.messageCount === 1 ? '' : 's'} · Moved to trash {formatTimestamp(c.deletedAt)}
                  {c.deletedBy ? ` by ${c.deletedBy}` : ''}
                </p>
              </div>
              <div className="shrink-0 flex items-center gap-1.5">
                <button
                  onClick={() => restore(c)}
                  disabled={busyId === c.id}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border bg-white text-[13px] font-medium transition-colors hover:bg-gray-50 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  style={{ borderColor: '#e6e6e6', color: '#141414' }}
                >
                  <RotateCcw size={13} /> Restore
                </button>
                <button
                  onClick={() => deleteForever(c)}
                  disabled={busyId === c.id}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-white text-[13px] font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  style={{ background: '#ba0c2f' }}
                  onMouseEnter={(e) => { if (!e.currentTarget.disabled) e.currentTarget.style.background = '#9e1b34'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = '#ba0c2f'; }}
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
