'use client';

import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, History } from 'lucide-react';
import AdminPageHeader, { formatTimestamp } from '@/components/admin/AdminPageHeader';

interface ActivityEntry {
  id: number;
  adminEmail: string;
  action: string;
  actionLabel: string;
  targetType: string;
  targetId: string | null;
  detail: string | null;
  createdAt: string;
}

interface ActivityResponse {
  entries: ActivityEntry[];
  actions: { value: string; label: string }[];
  admins: string[];
  total: number;
  page: number;
  totalPages: number;
}

const selectClass = 'rounded-lg border bg-white px-2.5 py-1.5 text-[13px] cursor-pointer';
const selectStyle = { borderColor: '#e6e6e6', color: '#141414' };
const pagerClass =
  'inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border bg-white text-[13px] font-medium transition-colors hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer';

export default function ActivityPage() {
  const [data, setData] = useState<ActivityResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [action, setAction] = useState('');
  const [admin, setAdmin] = useState('');
  const [page, setPage] = useState(1);

  const params = useCallback(
    (extra: Record<string, string> = {}) => {
      const sp = new URLSearchParams(extra);
      if (action) sp.set('action', action);
      if (admin) sp.set('admin', admin);
      return sp.toString();
    },
    [action, admin]
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/activity?${params({ page: String(page) })}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`Failed: ${res.status}`);
      setData(await res.json());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load the activity log');
    } finally {
      setLoading(false);
    }
  }, [params, page]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load on filter/page change, same pattern as the other admin pages
    load();
  }, [load]);

  function changeFilter(set: (v: string) => void, value: string) {
    set(value);
    setPage(1);
  }

  return (
    <div className="min-h-dvh" style={{ background: '#f6f6f8' }}>
      <AdminPageHeader
        title="Activity log"
        subtitle="Who did what in the admin pages, newest first"
        onRefresh={load}
        loading={loading}
      />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6">
        {error && (
          <div className="mb-4 bg-red-50 border border-red-200 text-red-800 rounded-lg px-4 py-3 text-sm">{error}</div>
        )}

        <div className="flex items-center gap-2 mb-4 flex-wrap">
          <label htmlFor="activity-action" className="sr-only">
            Action
          </label>
          <select
            id="activity-action"
            value={action}
            onChange={(e) => changeFilter(setAction, e.target.value)}
            className={selectClass}
            style={selectStyle}
          >
            <option value="">All actions</option>
            {data?.actions.map((a) => (
              <option key={a.value} value={a.value}>
                {a.label}
              </option>
            ))}
          </select>
          <label htmlFor="activity-admin" className="sr-only">
            Admin
          </label>
          <select
            id="activity-admin"
            value={admin}
            onChange={(e) => changeFilter(setAdmin, e.target.value)}
            className={selectClass}
            style={selectStyle}
          >
            <option value="">All admins</option>
            {data?.admins.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
          <a
            href={`/api/admin/activity?${params({ format: 'csv' })}`}
            className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border bg-white text-[13px] font-medium transition-colors hover:bg-gray-50 no-underline"
            style={{ borderColor: '#e6e6e6', color: '#141414' }}
            title="Download the entries that match these filters as a CSV file"
          >
            <Download size={13} /> Export CSV
          </a>
        </div>

        {!data && loading && (
          <p className="text-center py-16 text-sm" style={{ color: '#999' }}>
            Loading activity…
          </p>
        )}

        {data && data.entries.length === 0 && !loading && (
          <div className="bg-white rounded-xl border shadow-sm p-8 text-center" style={{ borderColor: '#e6e6e6' }}>
            <History size={28} className="mx-auto mb-2 text-gray-300" />
            <p className="text-sm font-medium" style={{ color: '#141414' }}>No activity yet</p>
            <p className="text-xs mt-1" style={{ color: '#666' }}>
              {action || admin ? 'Nothing matches these filters.' : 'Admin actions will be recorded here from now on.'}
            </p>
          </div>
        )}

        {data && data.entries.length > 0 && (
          <div className="bg-white rounded-xl border shadow-sm overflow-hidden" style={{ borderColor: '#e6e6e6' }}>
            <div className="overflow-x-auto">
              <table className="w-full text-[13px]">
                <thead>
                  <tr
                    className="text-left text-[10px] font-semibold uppercase tracking-wider border-b"
                    style={{ color: '#999', borderColor: '#f0f0f0' }}
                  >
                    <th className="px-4 py-2.5 font-semibold">When</th>
                    <th className="px-4 py-2.5 font-semibold">Admin</th>
                    <th className="px-4 py-2.5 font-semibold">Action</th>
                    <th className="px-4 py-2.5 font-semibold">Detail</th>
                  </tr>
                </thead>
                <tbody>
                  {data.entries.map((e) => (
                    <tr key={e.id} className="border-t align-top" style={{ borderColor: '#f5f5f5' }}>
                      <td className="px-4 py-2.5 whitespace-nowrap text-[12px]" style={{ color: '#666' }}>
                        {formatTimestamp(e.createdAt)}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap" style={{ color: '#141414' }}>
                        {e.adminEmail}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap font-medium" style={{ color: '#141414' }}>
                        {e.actionLabel}
                      </td>
                      <td className="px-4 py-2.5 max-w-[380px]" style={{ color: '#444' }}>
                        <span className="line-clamp-2" title={e.detail ?? undefined}>
                          {e.detail ?? '—'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {data && data.totalPages > 1 && (
          <div className="mt-4 flex items-center justify-between gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1 || loading}
              className={pagerClass}
              style={{ borderColor: '#e6e6e6', color: '#141414' }}
            >
              <ChevronLeft size={14} /> Prev
            </button>
            <span className="text-[12px]" style={{ color: '#666' }}>
              Page {data.page} of {data.totalPages}
              <span className="hidden sm:inline"> · {data.total} total</span>
            </span>
            <button
              onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
              disabled={page >= data.totalPages || loading}
              className={pagerClass}
              style={{ borderColor: '#e6e6e6', color: '#141414' }}
            >
              Next <ChevronRight size={14} />
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
