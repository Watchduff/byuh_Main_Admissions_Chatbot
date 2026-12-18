'use client';

import Image from 'next/image';
import { RefreshCw } from 'lucide-react';
import AdminMenu from '@/components/AdminMenu';

// The red admin page header used across the admin pages (logo, title,
// subtitle, Refresh, Menu), as one component for the pages added with the
// side panel. Matches the markup the older pages write out inline.
export default function AdminPageHeader({
  title,
  subtitle,
  onRefresh,
  loading = false,
}: {
  title: string;
  subtitle: string;
  onRefresh?: () => void;
  loading?: boolean;
}) {
  return (
    <header className="px-4 sm:px-6 py-4 shadow-sm" style={{ background: '#ba0c2f' }}>
      <div className="max-w-6xl mx-auto flex items-center gap-3">
        <Image
          src="/logo.png"
          alt="BYU–Hawaii"
          width={140}
          height={36}
          className="h-8 w-auto brightness-0 invert"
          priority
        />
        <div className="flex-1 min-w-0">
          <h1 className="text-[17px] sm:text-lg font-semibold text-white tracking-wide leading-tight">{title}</h1>
          <p className="text-[11px] sm:text-xs text-white/70 mt-0.5">{subtitle}</p>
        </div>
        {onRefresh && (
          <button
            onClick={onRefresh}
            className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[13px] font-medium text-white/90 hover:text-white border border-white/20 hover:bg-white/10 transition-colors cursor-pointer"
            title="Refresh"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        )}
        <AdminMenu />
      </div>
    </header>
  );
}

export function formatTimestamp(iso: string | null): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}
