import AdminSidebar from '@/components/AdminSidebar';

// Shared frame for every admin page: the side panel on the left and the page,
// unchanged, on the right. "(admin)" is a route group, so it does not appear
// in URLs; /monitor is still /monitor.
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh" style={{ background: '#f6f6f8' }}>
      <AdminSidebar />
      <div className="flex-1 min-w-0">{children}</div>
    </div>
  );
}
