import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { pool } from '@/db/index';
import { ensureTeamSchema } from '@/lib/team-access';
import { teamLabel } from '@/lib/teams';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { user: null },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  }
  // The person's team (Team access page), shown in the side panel. Never
  // lets a team lookup problem sign someone out.
  let team: string | null = null;
  try {
    await ensureTeamSchema();
    const res = await pool.query<{ team: string | null }>('SELECT team FROM users WHERE id = $1', [user.id]);
    team = res.rows[0]?.team ?? null;
  } catch (err) {
    console.error('[auth/me] could not read team:', err);
  }
  return NextResponse.json(
    { user: { ...user, team, teamLabel: teamLabel(team) } },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
