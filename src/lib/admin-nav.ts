import {
  BarChart3,
  ClipboardCheck,
  DatabaseZap,
  GitCommitHorizontal,
  Globe2,
  History,
  Inbox,
  LayoutDashboard,
  MessageSquare,
  MessagesSquare,
  Ticket,
  Trash2,
  Users,
  type LucideIcon,
} from 'lucide-react';

// Single list of admin destinations, shared by the header "Menu" dropdown
// (AdminMenu) and the admin side panel (AdminSidebar), so both always offer
// the same pages in the same order.
export type AdminNavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Shows the pending-support count badge. */
  notify?: 'support' | 'tickets';
};

export type AdminNavGroup = { label: string; items: AdminNavItem[] };

export const ADMIN_NAV_GROUPS: AdminNavGroup[] = [
  {
    label: 'Console',
    items: [
      { href: '/overview', label: 'Overview', icon: LayoutDashboard },
      { href: '/conversations', label: 'Conversations', icon: MessagesSquare },
      { href: '/monitor', label: 'Monitoring', icon: BarChart3 },
      { href: '/support', label: 'Support', icon: Inbox, notify: 'support' },
      { href: '/trash', label: 'Trash', icon: Trash2 },
      { href: '/activity', label: 'Activity log', icon: History },
    ],
  },
  {
    label: 'Content',
    items: [
      { href: '/reviews', label: 'Answer reviews', icon: ClipboardCheck },
      { href: '/scraping', label: 'Data and scraping', icon: DatabaseZap },
      { href: '/countries', label: 'Country criteria', icon: Globe2 },
    ],
  },
  {
    label: 'System',
    items: [
      { href: '/tickets', label: 'Support tickets', icon: Ticket, notify: 'tickets' },
      { href: '/team', label: 'Team access', icon: Users },
      { href: '/version', label: 'Version', icon: GitCommitHorizontal },
    ],
  },
];

export const CHATBOT_NAV_ITEM: AdminNavItem = { href: '/', label: 'Chatbot', icon: MessageSquare };

/** Flat list: the chatbot first, then every admin page in group order. */
export const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  CHATBOT_NAV_ITEM,
  ...ADMIN_NAV_GROUPS.flatMap((g) => g.items),
];

/** True when `pathname` is `href` or a page beneath it. */
export function isNavActive(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(href + '/');
}
