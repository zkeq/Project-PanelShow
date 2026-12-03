"use client";

import { usePathname } from 'next/navigation';
import { AdminGuard } from '@/components/admin/AdminGuard';
import { AdminWorkspace } from '@/components/admin/AdminWorkspace';
import { TourOverlay } from '@/components/admin/tour/TourOverlay';
import { TourAutoStart } from '@/components/admin/tour/TourAutoStart';
import { TourPreviewReady } from '@/components/admin/tour/TourPreview';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname === '/admin/login' || pathname.startsWith('/admin/login/')) return <>{children}</>;

  return <AdminGuard>
    <TourOverlay />
    <TourPreviewReady />
    {pathname === '/admin/welcome' ? children : (
      <AdminWorkspace>
        <TourAutoStart />
        {children}
      </AdminWorkspace>
    )}
  </AdminGuard>;
}
