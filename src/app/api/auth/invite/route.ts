import { NextRequest, NextResponse } from 'next/server';
import { authRateLimit } from '@/lib/auth-rate-limit';
import { findOpenInvite } from '@/lib/team-access';
import { teamLabel } from '@/lib/teams';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Look up an invite link for the sign-up page, so it can show the invited
// email and team. Only someone holding the link's token can ask.
export async function GET(req: NextRequest) {
  const limited = authRateLimit(req, 'invite');
  if (limited) return limited;

  const token = req.nextUrl.searchParams.get('token') ?? '';
  const invite = await findOpenInvite(token);
  if (!invite) {
    return NextResponse.json(
      { error: 'This invite link is not valid. It may have been used already or have expired. Ask an admin for a new one.' },
      { status: 404 }
    );
  }
  return NextResponse.json({ email: invite.email, teamLabel: invite.team ? teamLabel(invite.team) : null });
}
