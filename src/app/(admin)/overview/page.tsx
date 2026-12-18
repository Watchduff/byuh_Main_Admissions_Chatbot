'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Bookmark, ClipboardCheck, History, Inbox, Tags, Trash2 } from 'lucide-react';
import AdminPageHeader, { formatTimestamp } from '@/components/admin/AdminPageHeader';
import { CHATBOTS } from '@/lib/chatbots';

interface OverviewResponse {
  conversations: { total: number; today: number; yesterday: number };
  month: {
    conversations: number;
    questions: number;
    escalated: number;
    handledWithoutStaff: number;
    staffHoursSaved: number;
    minutesPerConversation: number;
  };
  queues: { pendingSupport: number; openReviews: number; flagged: number; trashed: number };
  topTopics: { label: string; count: number; pct: number }[];
  topicSample: number;
  recentActivity: { id: number; adminEmail: string; actionLabel: string; detail: string | null; createdAt: string }[];
}

const card = 'bg-white rounded-xl border shadow-sm';
const border = { borderColor: '#e6e6e6' };

function trendText(today: number, yesterday: number): string {
  const diff = today - yesterday;
  if (diff > 0) return `↑ ${diff} vs yesterday`;
  if (diff < 0) return `↓ ${Math.abs(diff)} vs yesterday`;
  return 'Same as yesterday';
}

function StatCard({
  label,
  value,
  sub,
  href,
  accent,
}: {
  label: string;
  value: string;
  sub: string;
  href: string;
  accent?: string;
}) {
  return (
    <Link href={href} className={`${card} block px-4 py-3.5 transition-all hover:shadow-md`} style={border}>
      <div className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: '#999' }}>
        {label}
      </div>
      <div className="mt-1 text-[24px] font-bold leading-none" style={{ color: accent ?? '#141414' }}>
        {value}
      </div>
      <div className="mt-1 text-[11px]" style={{ color: '#888' }}>
        {sub}
      </div>
    </Link>
  );
}

function QueueRow({
  href,
  icon: Icon,
  label,
  count,
  urgent,
}: {
  href: string;
  icon: typeof Inbox;
  label: string;
  count: number;
  urgent?: boolean;
}) {
  const hot = urgent && count > 0;
  return (
    <Link href={href} className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50 transition-colors">
      <Icon size={15} style={{ color: hot ? '#ba0c2f' : '#666' }} />
      <span className="flex-1 text-[13px] font-medium" style={{ color: '#141414' }}>
        {label}
      </span>
      <span
        className="text-[12px] font-semibold rounded-full px-2 py-0.5 tabular-nums"
        style={{
          background: hot ? 'rgba(186,12,47,0.08)' : '#f6f6f8',
          color: hot ? '#ba0c2f' : '#444',
        }}
      >
        {count}
      </span>
    </Link>
  );
}

export default function OverviewPage() {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // '' = every chatbot; otherwise one chatbot id (src/lib/chatbots.ts).
  const [chatbot, setChatbot] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = chatbot ? `?chatbot=${encodeURIComponent(chatbot)}` : '';
      const res = await fetch(`/api/admin/overview${qs}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`Failed: ${res.status}`);
      setData(await res.json());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load the overview');
    } finally {
      setLoading(false);
    }
  }, [chatbot]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial load, same pattern as the other admin pages
    load();
  }, [load]);

  const monthLabel = new Date().toLocaleDateString(undefined, { month: 'long', year: 'numeric', timeZone: 'Pacific/Honolulu' });

  return (
    <div className="min-h-dvh" style={{ background: '#f6f6f8' }}>
      <AdminPageHeader
        title="Overview"
        subtitle={`At-a-glance summary of the assistant · ${monthLabel}`}
        onRefresh={load}
        loading={loading}
      />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6">
        {error && (
          <div className="mb-4 bg-red-50 border border-red-200 text-red-800 rounded-lg px-4 py-3 text-sm">{error}</div>
        )}

        <div className="mb-4 flex items-center gap-2">
          <label htmlFor="overview-chatbot" className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: '#666' }}>
            Chatbot
          </label>
          <select
            id="overview-chatbot"
            value={chatbot}
            onChange={(e) => setChatbot(e.target.value)}
            className="rounded-lg border px-3 py-1.5 text-[13px] outline-none bg-white cursor-pointer"
            style={{ borderColor: '#e6e6e6', color: '#141414' }}
          >
            <option value="">All chatbots</option>
            {CHATBOTS.map((c) => (
              <option key={c.id} value={c.id}>{c.label}</option>
            ))}
          </select>
        </div>

        {!data && loading && (
          <p className="text-center py-16 text-sm" style={{ color: '#999' }}>
            Loading overview…
          </p>
        )}

        {data && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5">
              <StatCard
                label="Conversations"
                value={data.conversations.total.toLocaleString()}
                sub="All time"
                href="/conversations"
              />
              <StatCard
                label="Today's conversations"
                value={data.conversations.today.toLocaleString()}
                sub={`${trendText(data.conversations.today, data.conversations.yesterday)} · Hawaii time`}
                href="/monitor"
              />
              <StatCard
                label="Staff hours saved"
                value={`${data.month.staffHoursSaved}h`}
                sub={`This month · estimate, ${data.month.minutesPerConversation} min per conversation handled without staff`}
                href="/monitor"
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-5">
              {/* Top topics */}
              <section className={`${card} overflow-hidden`} style={border}>
                <div className="px-4 py-3 border-b flex items-center gap-2" style={{ borderColor: '#f0f0f0' }}>
                  <Tags size={14} style={{ color: '#ba0c2f' }} />
                  <h2 className="text-[14px] font-semibold" style={{ color: '#141414' }}>
                    Top topics this month
                  </h2>
                  <span className="text-[11px]" style={{ color: '#999' }}>
                    ({data.topicSample.toLocaleString()} conversation{data.topicSample === 1 ? '' : 's'})
                  </span>
                </div>
                {data.topTopics.length === 0 ? (
                  <p className="px-4 py-8 text-center text-[13px]" style={{ color: '#999' }}>
                    No conversations yet this month.
                  </p>
                ) : (
                  <div className="px-4 py-3 space-y-3">
                    {data.topTopics.map((t) => (
                      <div key={t.label}>
                        <div className="flex items-center justify-between text-[13px] mb-1">
                          <span className="font-medium" style={{ color: '#141414' }}>
                            {t.label}
                          </span>
                          <span className="tabular-nums text-[12px]" style={{ color: '#666' }}>
                            {t.pct}% · {t.count}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full overflow-hidden" style={{ background: '#f0f0f0' }}>
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${t.pct}%`, background: t.label === 'Other' ? '#c4c4c4' : '#ba0c2f' }}
                          />
                        </div>
                      </div>
                    ))}
                    <p className="pt-1 text-[11px]" style={{ color: '#999' }}>
                      Sorted by keywords in each conversation&apos;s first question, so treat it as a rough guide.
                    </p>
                  </div>
                )}
              </section>

              <div className="space-y-5">
                {/* Needs attention */}
                <section className={`${card} overflow-hidden`} style={border}>
                  <div className="px-4 py-3 border-b" style={{ borderColor: '#f0f0f0' }}>
                    <h2 className="text-[14px] font-semibold" style={{ color: '#141414' }}>
                      Needs attention
                    </h2>
                  </div>
                  <div className="divide-y" style={{ borderColor: '#f5f5f5' }}>
                    <QueueRow href="/support" icon={Inbox} label="Pending support requests" count={data.queues.pendingSupport} urgent />
                    <QueueRow href="/reviews" icon={ClipboardCheck} label="Open answer reviews" count={data.queues.openReviews} urgent />
                    <QueueRow href="/conversations" icon={Bookmark} label="Flagged conversations" count={data.queues.flagged} />
                    <QueueRow href="/trash" icon={Trash2} label="In trash" count={data.queues.trashed} />
                  </div>
                </section>

                {/* Recent activity */}
                <section className={`${card} overflow-hidden`} style={border}>
                  <div className="px-4 py-3 border-b flex items-center gap-2" style={{ borderColor: '#f0f0f0' }}>
                    <History size={14} style={{ color: '#ba0c2f' }} />
                    <h2 className="flex-1 text-[14px] font-semibold" style={{ color: '#141414' }}>
                      Recent admin activity
                    </h2>
                    <Link href="/activity" className="text-[12px] font-medium hover:underline" style={{ color: '#ba0c2f' }}>
                      View all →
                    </Link>
                  </div>
                  {data.recentActivity.length === 0 ? (
                    <p className="px-4 py-6 text-center text-[13px]" style={{ color: '#999' }}>
                      No admin actions recorded yet.
                    </p>
                  ) : (
                    <ul className="divide-y" style={{ borderColor: '#f5f5f5' }}>
                      {data.recentActivity.map((a) => (
                        <li key={a.id} className="px-4 py-2.5">
                          <p className="text-[13px] font-medium" style={{ color: '#141414' }}>
                            {a.actionLabel}
                          </p>
                          {a.detail && (
                            <p className="text-[12px] truncate" style={{ color: '#666' }} title={a.detail}>
                              {a.detail}
                            </p>
                          )}
                          <p className="text-[10px] mt-0.5" style={{ color: '#aaa' }}>
                            {a.adminEmail} · {formatTimestamp(a.createdAt)}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
