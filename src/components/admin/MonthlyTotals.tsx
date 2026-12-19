'use client';

import { useEffect, useState } from 'react';
import { CalendarDays, Download } from 'lucide-react';

// Month-by-month totals for one year (Hawaii time), shown on the Monitoring
// page. Data from /api/admin/monitor/monthly; styled like the page's other cards.

interface MonthRow {
  month: number;
  conversations: number;
  questions: number;
  escalations: number;
  thumbsUp: number;
  thumbsDown: number;
}

interface MonthlyResponse {
  year: number;
  years: number[];
  months: MonthRow[];
}

function monthName(year: number, month: number): string {
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleString(undefined, { month: 'short', timeZone: 'UTC' });
}

/** `chatbot`: '' for every chatbot, else one chatbot id (src/lib/chatbots.ts). */
export default function MonthlyTotals({ chatbot = '' }: { chatbot?: string }) {
  const [year, setYear] = useState<number | null>(null);
  const [data, setData] = useState<MonthlyResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const sp = new URLSearchParams();
    if (year) sp.set('year', String(year));
    if (chatbot) sp.set('chatbot', chatbot);
    fetch(`/api/admin/monitor/monthly?${sp.toString()}`, { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) throw new Error(`Failed: ${res.status}`);
        return (await res.json()) as MonthlyResponse;
      })
      .then((d) => {
        if (cancelled) return;
        setData(d);
        setError(null);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load monthly totals');
      });
    return () => {
      cancelled = true;
    };
  }, [year, chatbot]);

  const shownYear = data?.year ?? year;
  const max = Math.max(1, ...(data?.months.map((m) => m.questions) ?? [0]));
  const totals = data?.months.reduce(
    (t, m) => ({
      conversations: t.conversations + m.conversations,
      questions: t.questions + m.questions,
      escalations: t.escalations + m.escalations,
      thumbsUp: t.thumbsUp + m.thumbsUp,
      thumbsDown: t.thumbsDown + m.thumbsDown,
    }),
    { conversations: 0, questions: 0, escalations: 0, thumbsUp: 0, thumbsDown: 0 }
  );

  return (
    <section className="mt-5 bg-white rounded-xl border shadow-sm overflow-hidden" style={{ borderColor: '#e6e6e6' }}>
      <div className="px-4 py-3 border-b flex items-center gap-2 flex-wrap" style={{ borderColor: '#f0f0f0' }}>
        <CalendarDays size={14} style={{ color: '#ba0c2f' }} />
        <h2 className="text-[14px] font-semibold" style={{ color: '#141414' }}>
          Monthly totals
        </h2>
        <span className="text-[11px]" style={{ color: '#999' }}>
          (Hawaii time)
        </span>
        <div className="ml-auto flex items-center gap-1.5">
          <label htmlFor="monthly-year" className="sr-only">
            Year
          </label>
          <select
            id="monthly-year"
            value={shownYear ?? ''}
            onChange={(e) => setYear(Number(e.target.value))}
            className="rounded-lg border bg-white px-2 py-1 text-[13px] cursor-pointer"
            style={{ borderColor: '#e6e6e6', color: '#141414' }}
          >
            {(data?.years ?? (shownYear ? [shownYear] : [])).map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          {shownYear && (
            <a
              href={`/api/admin/monitor/monthly?year=${shownYear}&format=csv${chatbot ? `&chatbot=${encodeURIComponent(chatbot)}` : ''}`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border bg-white text-[12px] font-medium transition-colors hover:bg-gray-50 no-underline"
              style={{ borderColor: '#e6e6e6', color: '#141414' }}
              title="Download this year's monthly totals as a CSV file"
            >
              <Download size={12} /> CSV
            </a>
          )}
        </div>
      </div>

      {error && <p className="px-4 py-6 text-center text-[13px]" style={{ color: '#ba0c2f' }}>{error}</p>}
      {!data && !error && (
        <p className="px-4 py-6 text-center text-[13px]" style={{ color: '#999' }}>
          Loading monthly totals…
        </p>
      )}

      {data && totals && (
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="text-left text-[10px] font-semibold uppercase tracking-wider" style={{ color: '#999' }}>
                <th className="px-4 py-2 font-semibold">Month</th>
                <th className="px-4 py-2 font-semibold w-[35%]">Questions</th>
                <th className="px-4 py-2 font-semibold text-right">Conversations</th>
                <th className="px-4 py-2 font-semibold text-right">Escalations</th>
                <th className="px-4 py-2 font-semibold text-right">👍</th>
                <th className="px-4 py-2 font-semibold text-right">👎</th>
              </tr>
            </thead>
            <tbody>
              {data.months.map((m) => {
                const empty = m.questions === 0 && m.conversations === 0;
                return (
                  <tr key={m.month} className="border-t" style={{ borderColor: '#f5f5f5', color: empty ? '#bbb' : '#141414' }}>
                    <td className="px-4 py-2 font-medium">{monthName(data.year, m.month)}</td>
                    <td className="px-4 py-2">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: '#f0f0f0' }}>
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${(m.questions / max) * 100}%`, background: '#ba0c2f' }}
                          />
                        </div>
                        <span className="w-12 text-right tabular-nums">{m.questions.toLocaleString()}</span>
                      </div>
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums">{m.conversations.toLocaleString()}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{m.escalations.toLocaleString()}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{m.thumbsUp.toLocaleString()}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{m.thumbsDown.toLocaleString()}</td>
                  </tr>
                );
              })}
              <tr className="border-t font-semibold" style={{ borderColor: '#e6e6e6', color: '#141414', background: '#fafafb' }}>
                <td className="px-4 py-2">Total</td>
                <td className="px-4 py-2 text-right tabular-nums">{totals.questions.toLocaleString()}</td>
                <td className="px-4 py-2 text-right tabular-nums">{totals.conversations.toLocaleString()}</td>
                <td className="px-4 py-2 text-right tabular-nums">{totals.escalations.toLocaleString()}</td>
                <td className="px-4 py-2 text-right tabular-nums">{totals.thumbsUp.toLocaleString()}</td>
                <td className="px-4 py-2 text-right tabular-nums">{totals.thumbsDown.toLocaleString()}</td>
              </tr>
            </tbody>
          </table>
          <p className="px-4 py-2 text-[11px] border-t" style={{ borderColor: '#f5f5f5', color: '#999' }}>
            Conversations are counted in every month they had messages, so the yearly total can be higher than the
            number of separate conversations.
          </p>
        </div>
      )}
    </section>
  );
}
