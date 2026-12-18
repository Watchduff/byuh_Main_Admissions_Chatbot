import { pool } from '@/db/index';
import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { ACTIVITY_ACTIONS, csvResponse, ensureAdminConsoleSchema } from '@/lib/admin-console';

export const runtime = 'nodejs';

const PAGE_SIZE = 25;
const EXPORT_LIMIT = 5000;

type Row = {
  id: number;
  admin_email: string;
  action: keyof typeof ACTIVITY_ACTIONS;
  target_type: string;
  target_id: string | null;
  detail: string | null;
  created_at: string;
};

// The admin activity log, newest first. Optional filters: `action` (one of
// ACTIVITY_ACTIONS) and `admin` (exact email). `?format=csv` downloads every
// matching entry (up to EXPORT_LIMIT) instead of one page.
export async function GET(req: NextRequest) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  await ensureAdminConsoleSchema();

  const sp = req.nextUrl.searchParams;
  const action = sp.get('action');
  const admin = sp.get('admin')?.trim();
  const page = Math.max(1, Math.floor(Number(sp.get('page'))) || 1);

  const params: string[] = [];
  const conditions: string[] = [];
  if (action && Object.hasOwn(ACTIVITY_ACTIONS, action)) {
    params.push(action);
    conditions.push(`action = $${params.length}`);
  }
  if (admin) {
    params.push(admin);
    conditions.push(`admin_email = $${params.length}`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const label = (a: string) => ACTIVITY_ACTIONS[a as keyof typeof ACTIVITY_ACTIONS] ?? a;

  if (sp.get('format') === 'csv') {
    const rows = await pool.query<Row>(
      `SELECT * FROM admin_activity_log ${where} ORDER BY created_at DESC LIMIT ${EXPORT_LIMIT}`,
      params
    );
    return csvResponse(
      `activity-log-${new Date().toISOString().slice(0, 10)}.csv`,
      ['When', 'Admin', 'Action', 'Target type', 'Target ID', 'Detail'],
      rows.rows.map((r) => [r.created_at, r.admin_email, label(r.action), r.target_type, r.target_id, r.detail])
    );
  }

  const [count, rows, admins] = await Promise.all([
    pool.query<{ total: string }>(`SELECT COUNT(*) AS total FROM admin_activity_log ${where}`, params),
    pool.query<Row>(
      `SELECT * FROM admin_activity_log ${where}
        ORDER BY created_at DESC
        LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}`,
      params
    ),
    pool.query<{ admin_email: string }>('SELECT DISTINCT admin_email FROM admin_activity_log ORDER BY admin_email'),
  ]);
  const total = Number(count.rows[0]?.total ?? 0);

  return NextResponse.json({
    entries: rows.rows.map((r) => ({
      id: r.id,
      adminEmail: r.admin_email,
      action: r.action,
      actionLabel: label(r.action),
      targetType: r.target_type,
      targetId: r.target_id,
      detail: r.detail,
      createdAt: r.created_at,
    })),
    actions: Object.entries(ACTIVITY_ACTIONS).map(([value, l]) => ({ value, label: l })),
    admins: admins.rows.map((r) => r.admin_email),
    total,
    page,
    totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  });
}
