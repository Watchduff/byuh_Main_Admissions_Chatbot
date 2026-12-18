'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { ADMIN_NAV_GROUPS, CHATBOT_NAV_ITEM, isNavActive, type AdminNavItem } from '@/lib/admin-nav';

// Left-hand side panel shown beside every admin page (see app/(admin)/layout).
// It uses the same destinations, colours and item styling as the header
// "Menu" dropdown, which stays in place on every page and is the navigation
// on small screens, where this panel is hidden.
//
// The panel can be collapsed to icons only; that choice is remembered in
// localStorage on this device.

const COLLAPSE_KEY = 'byuh_admin_sidebar_collapsed';
const RED = '#ba0c2f';

type AuthUser = { id: string; email: string; role: string; teamLabel?: string };

export default function AdminSidebar() {
  const pathname = usePathname();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  // Open support tickets, shown as a count on "Support tickets".
  const [openTickets, setOpenTickets] = useState(0);

  useEffect(() => {
    // Read the saved preference after mount so server and client HTML match.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of a browser-only value
    setCollapsed(window.localStorage.getItem(COLLAPSE_KEY) === '1');
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/auth/me', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : { user: null }))
      .then((data: { user: AuthUser | null }) => {
        if (!cancelled) setUser(data.user);
      })
      .catch(() => {
        // Treat as signed out; the page itself handles the redirect.
      });
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  // Refresh the open-ticket count on every page change, once signed in.
  useEffect(() => {
    if (user?.role !== 'admin') return;
    let cancelled = false;
    fetch('/api/admin/tickets?status=open', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : []))
      .then((rows: unknown[]) => {
        if (!cancelled) setOpenTickets(Array.isArray(rows) ? rows.length : 0);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user?.role, pathname]);

  function toggleCollapsed() {
    setCollapsed((v) => {
      const next = !v;
      window.localStorage.setItem(COLLAPSE_KEY, next ? '1' : '0');
      return next;
    });
  }

  if (user?.role !== 'admin') return null;

  return (
    <aside
      aria-label="Admin navigation"
      className={`hidden md:flex shrink-0 flex-col sticky top-0 h-dvh border-r bg-white transition-[width] duration-200 ${
        collapsed ? 'w-[60px]' : 'w-[220px]'
      }`}
      style={{ borderColor: '#e6e6e6' }}
    >
      <div
        className={`flex items-center h-[64px] border-b ${collapsed ? 'justify-center px-2' : 'justify-between px-4'}`}
        style={{ borderColor: '#f0f0f0' }}
      >
        {!collapsed && (
          <div className="min-w-0">
            <div className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: '#888' }}>
              BYU–Hawaii
            </div>
            <div className="text-[13px] font-semibold truncate" style={{ color: RED }}>
              Admissions admin
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={toggleCollapsed}
          aria-label={collapsed ? 'Expand side panel' : 'Collapse side panel'}
          title={collapsed ? 'Expand side panel' : 'Collapse side panel'}
          className="p-1.5 rounded-md transition-colors cursor-pointer hover:bg-[#fafafb]"
          style={{ color: '#666' }}
        >
          {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto py-2">
        <NavLink item={CHATBOT_NAV_ITEM} pathname={pathname} collapsed={collapsed} />
        {ADMIN_NAV_GROUPS.map((group) => (
          <div key={group.label} className="mt-3">
            {collapsed ? (
              <div className="mx-3 mb-1 h-px" style={{ background: '#f0f0f0' }} aria-hidden="true" />
            ) : (
              <div className="px-4 pb-1 text-[10px] font-semibold uppercase tracking-wider" style={{ color: '#999' }}>
                {group.label}
              </div>
            )}
            {group.items.map((item) => (
              <NavLink
                key={item.href}
                item={item}
                pathname={pathname}
                collapsed={collapsed}
                count={item.notify === 'tickets' ? openTickets : 0}
              />
            ))}
          </div>
        ))}
      </nav>

      {!collapsed && (
        <div className="px-4 py-3 border-t" style={{ borderColor: '#f0f0f0', background: '#fafafb' }}>
          <div className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: '#888' }}>
            Signed in as
          </div>
          <div className="text-[12px] font-medium truncate" style={{ color: '#141414' }} title={user.email}>
            {user.email}
          </div>
          {user.teamLabel && (
            <div className="text-[11px] mt-0.5" style={{ color: '#666' }}>
              {user.teamLabel}
            </div>
          )}
        </div>
      )}
    </aside>
  );
}

function NavLink({
  item,
  pathname,
  collapsed,
  count = 0,
}: {
  item: AdminNavItem;
  pathname: string | null;
  collapsed: boolean;
  /** Number shown as a small badge (e.g. open tickets); hidden when 0. */
  count?: number;
}) {
  const active = isNavActive(pathname, item.href);
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      aria-current={active ? 'page' : undefined}
      title={collapsed ? item.label : undefined}
      className={`relative flex items-center gap-2.5 mx-2 rounded-md text-[13px] transition-colors ${
        collapsed ? 'justify-center px-2 py-2.5' : 'px-3 py-2'
      } ${active ? '' : 'hover:bg-[#fafafb]'}`}
      style={{
        background: active ? 'rgba(186, 12, 47, 0.06)' : undefined,
        color: active ? RED : '#141414',
        fontWeight: active ? 600 : 500,
      }}
    >
      {active && (
        <span
          aria-hidden="true"
          className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-full"
          style={{ background: RED }}
        />
      )}
      <Icon size={15} className="shrink-0" />
      {!collapsed && <span className="truncate flex-1">{item.label}</span>}
      {collapsed && <span className="sr-only">{item.label}</span>}
      {count > 0 && (
        <span
          className={`text-[10px] font-semibold rounded-full px-1.5 leading-[16px] tabular-nums ${collapsed ? 'absolute top-1 right-1' : ''}`}
          style={{ background: RED, color: 'white' }}
          aria-label={`${count} open`}
        >
          {count}
        </span>
      )}
    </Link>
  );
}
