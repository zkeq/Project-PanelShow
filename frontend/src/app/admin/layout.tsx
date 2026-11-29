"use client";

import { usePathname } from 'next/navigation';
import { AdminGuard } from '@/components/admin/AdminGuard';
import { AdminWorkspace } from '@/components/admin/AdminWorkspace';
import { TourOverlay } from '@/components/admin/tour/TourOverlay';
import { TourPreviewReady } from '@/components/admin/tour/TourPreview';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname === '/admin/login' || pathname.startsWith('/admin/login/')) return <>{children}</>;

  return <AdminGuard>
    <TourOverlay />
    <TourPreviewReady />
    {pathname === '/admin/welcome' ? children : <AdminWorkspace>{children}</AdminWorkspace>}
  </AdminGuard>;
}
