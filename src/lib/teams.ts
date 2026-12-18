// Teams that admin accounts can belong to. Every admin account has full
// rights in the admin panel; the team says where the person works, so the
// Team access page can show it and IT Office members can be told about new
// support tickets. Browser-safe: no database or Node imports.

export interface Team {
  id: string;
  label: string;
  /** Shown on the Team access page. */
  description: string;
}

export const TEAMS: readonly Team[] = [
  {
    id: 'it_office',
    label: 'IT Office',
    description: 'IT Office staff and student workers. Full admin rights; told about new support tickets.',
  },
];

/** Team id that is told about new support tickets. */
export const TICKET_TEAM = 'it_office';

export function isTeamId(value: unknown): value is string {
  return typeof value === 'string' && TEAMS.some((t) => t.id === value);
}

/** Display name for a team id; accounts without a team are "Admin". */
export function teamLabel(id: string | null | undefined): string {
  return TEAMS.find((t) => t.id === id)?.label ?? 'Admin';
}

/** How long an invite link works. */
export const INVITE_DAYS = 7;
