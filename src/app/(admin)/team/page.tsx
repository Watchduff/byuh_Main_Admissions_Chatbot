'use client';

import { useCallback, useEffect, useState } from 'react';
import { Check, Copy, MailPlus, UserMinus, Users, X } from 'lucide-react';
import AdminPageHeader, { formatTimestamp } from '@/components/admin/AdminPageHeader';
import { TEAMS } from '@/lib/teams';

interface Member {
  id: string;
  email: string;
  team: string | null;
  teamLabel: string;
  createdAt: string;
  isYou: boolean;
}

interface Invite {
  id: number;
  email: string;
  team: string | null;
  teamLabel: string;
  invitedBy: string;
  expiresAt: string;
  createdAt: string;
}

const card = 'bg-white rounded-xl border shadow-sm';
const border = { borderColor: '#e6e6e6' };
const fieldStyle = { borderColor: '#e6e6e6', color: '#141414' };

function TeamSelect({ value, onChange, id, disabled }: { value: string; onChange: (v: string) => void; id?: string; disabled?: boolean }) {
  return (
    <select
      id={id}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      className="rounded-lg border px-2.5 py-1.5 text-[13px] outline-none bg-white cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
      style={fieldStyle}
    >
      {TEAMS.map((t) => (
        <option key={t.id} value={t.id}>{t.label}</option>
      ))}
      <option value="">Admin (no team)</option>
    </select>
  );
}

export default function TeamPage() {
  const [members, setMembers] = useState<Member[] | null>(null);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [email, setEmail] = useState('');
  const [team, setTeam] = useState(TEAMS[0]?.id ?? '');
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ email: string; link?: string; teamLabel: string; alreadyHasAccount: boolean } | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/team', { cache: 'no-store' });
      if (!res.ok) throw new Error(`Failed: ${res.status}`);
      const data: { users: Member[]; invites: Invite[] } = await res.json();
      setMembers(data.users);
      setInvites(data.invites);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load team access');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial load, same pattern as the other admin pages
    load();
  }, [load]);

  async function invite(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    setError(null);
    setResult(null);
    setCopied(false);
    try {
      const res = await fetch('/api/admin/team', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, team: team || null }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Failed: ${res.status}`);
      setResult(data);
      setEmail('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to give access');
    } finally {
      setSending(false);
    }
  }

  async function changeTeam(m: Member, next: string) {
    setBusyId(m.id);
    setError(null);
    try {
      const res = await fetch(`/api/admin/team/${m.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ team: next || null }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Failed: ${res.status}`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to change team');
    } finally {
      setBusyId(null);
    }
  }

  async function remove(m: Member) {
    if (!window.confirm(`Remove admin access for ${m.email}? They will be signed out and can't sign in again unless invited.`)) return;
    setBusyId(m.id);
    setError(null);
    try {
      const res = await fetch(`/api/admin/team/${m.id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Failed: ${res.status}`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove access');
    } finally {
      setBusyId(null);
    }
  }

  async function cancelInvite(i: Invite) {
    setBusyId(`invite-${i.id}`);
    setError(null);
    try {
      const res = await fetch(`/api/admin/team/invites/${i.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error(`Failed: ${res.status}`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to cancel the invite');
    } finally {
      setBusyId(null);
    }
  }

  async function copyLink(link: string) {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="min-h-dvh" style={{ background: '#f6f6f8' }}>
      <AdminPageHeader
        title="Team access"
        subtitle="Who can sign in to the admin panel. Everyone here has full admin rights."
        onRefresh={load}
        loading={loading}
      />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-5">
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-800 rounded-lg px-4 py-3 text-sm">{error}</div>
        )}

        {/* Give access */}
        <section className={card} style={border}>
          <div className="px-4 py-3 border-b flex items-center gap-2" style={{ borderColor: '#f0f0f0' }}>
            <MailPlus size={14} style={{ color: '#ba0c2f' }} />
            <h2 className="text-[14px] font-semibold" style={{ color: '#141414' }}>Give someone access</h2>
          </div>
          <form onSubmit={invite} className="px-4 py-4 flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="flex-1">
              <label htmlFor="team-invite-email" className="block text-[11px] font-semibold uppercase tracking-wider mb-1" style={{ color: '#666' }}>
                Email
              </label>
              <input
                id="team-invite-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="student.worker@byuh.edu"
                className="w-full rounded-lg border px-3 py-2 text-[14px] outline-none bg-white"
                style={fieldStyle}
                onFocus={(e) => { e.currentTarget.style.borderColor = '#ba0c2f'; }}
                onBlur={(e) => { e.currentTarget.style.borderColor = '#e6e6e6'; }}
              />
            </div>
            <div>
              <label htmlFor="team-invite-team" className="block text-[11px] font-semibold uppercase tracking-wider mb-1" style={{ color: '#666' }}>
                Team
              </label>
              <TeamSelect id="team-invite-team" value={team} onChange={setTeam} />
            </div>
            <button
              type="submit"
              disabled={sending || !email.trim()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-white text-[13px] font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              style={{ background: '#ba0c2f' }}
            >
              <MailPlus size={14} /> {sending ? 'Creating link…' : 'Create invite link'}
            </button>
          </form>
          <p className="px-4 pb-4 -mt-1 text-[12px]" style={{ color: '#888' }}>
            {TEAMS.map((t) => `${t.label}: ${t.description}`).join(' ')} The link works once, for 7 days, and only for that email.
          </p>

          {result && (
            <div className="mx-4 mb-4 rounded-lg border px-3 py-3 text-[13px]" style={{ borderColor: 'rgba(34,139,34,0.3)', background: 'rgba(34,139,34,0.04)' }}>
              {result.alreadyHasAccount ? (
                <p style={{ color: '#141414' }}>
                  <strong>{result.email}</strong> already has an account. Their team is now <strong>{result.teamLabel}</strong>.
                </p>
              ) : (
                <>
                  <p style={{ color: '#141414' }}>
                    Send this link to <strong>{result.email}</strong> ({result.teamLabel}). It is shown only now.
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <input
                      readOnly
                      value={result.link}
                      aria-label="Invite link"
                      onFocus={(e) => e.currentTarget.select()}
                      className="flex-1 min-w-0 rounded-lg border px-2.5 py-1.5 text-[12px] bg-white"
                      style={fieldStyle}
                    />
                    <button
                      type="button"
                      onClick={() => result.link && copyLink(result.link)}
                      className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border bg-white text-[12px] font-medium hover:bg-gray-50 cursor-pointer"
                      style={fieldStyle}
                    >
                      {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </section>

        {/* People with access */}
        <section className={`${card} overflow-hidden`} style={border}>
          <div className="px-4 py-3 border-b flex items-center gap-2" style={{ borderColor: '#f0f0f0' }}>
            <Users size={14} style={{ color: '#ba0c2f' }} />
            <h2 className="text-[14px] font-semibold" style={{ color: '#141414' }}>People with access</h2>
            <span className="text-[11px]" style={{ color: '#999' }}>({members?.length ?? 0})</span>
          </div>
          <ul className="divide-y" style={{ borderColor: '#f5f5f5' }}>
            {members?.map((m) => (
              <li key={m.id} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-2">
                <div className="flex-1 min-w-0">
                  <div className="text-[14px] font-medium truncate" style={{ color: '#141414' }}>
                    {m.email} {m.isYou && <span className="text-[11px] font-normal" style={{ color: '#999' }}>(you)</span>}
                  </div>
                  <div className="text-[11px]" style={{ color: '#999' }}>Since {formatTimestamp(m.createdAt)}</div>
                </div>
                <div className="shrink-0 flex items-center gap-2">
                  <TeamSelect value={m.team ?? ''} disabled={busyId === m.id} onChange={(v) => changeTeam(m, v)} />
                  {!m.isYou && (
                    <button
                      onClick={() => remove(m)}
                      disabled={busyId === m.id}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border bg-white text-[12px] font-medium hover:bg-gray-50 cursor-pointer disabled:opacity-40"
                      style={{ borderColor: '#e6e6e6', color: '#ba0c2f' }}
                      title={`Remove access for ${m.email}`}
                    >
                      <UserMinus size={12} /> Remove
                    </button>
                  )}
                </div>
              </li>
            ))}
            {members && members.length === 0 && (
              <li className="px-4 py-6 text-center text-[13px]" style={{ color: '#999' }}>No accounts yet.</li>
            )}
          </ul>
        </section>

        {/* Pending invites */}
        {invites.length > 0 && (
          <section className={`${card} overflow-hidden`} style={border}>
            <div className="px-4 py-3 border-b flex items-center gap-2" style={{ borderColor: '#f0f0f0' }}>
              <MailPlus size={14} style={{ color: '#ba0c2f' }} />
              <h2 className="text-[14px] font-semibold" style={{ color: '#141414' }}>Invites not used yet</h2>
            </div>
            <ul className="divide-y" style={{ borderColor: '#f5f5f5' }}>
              {invites.map((i) => (
                <li key={i.id} className="px-4 py-3 flex items-center gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="text-[14px] font-medium truncate" style={{ color: '#141414' }}>{i.email}</div>
                    <div className="text-[11px]" style={{ color: '#999' }}>
                      {i.teamLabel} · invited by {i.invitedBy} · expires {formatTimestamp(i.expiresAt)}
                    </div>
                  </div>
                  <button
                    onClick={() => cancelInvite(i)}
                    disabled={busyId === `invite-${i.id}`}
                    className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border bg-white text-[12px] font-medium hover:bg-gray-50 cursor-pointer disabled:opacity-40"
                    style={{ borderColor: '#e6e6e6', color: '#444' }}
                  >
                    <X size={12} /> Cancel
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}
