"use client";

import { useEffect, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/useAuthStore';
import { AdminWorkspaceSkeleton } from './AdminSkeleton';

export function AdminGuard({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const token = useAuthStore(state => state.token);
  const user = useAuthStore(state => state.user);
  const hydrated = useAuthStore(state => state.hydrated);
  const fetchUser = useAuthStore(state => state.fetchUser);
  const logout = useAuthStore(state => state.logout);
  const [verifiedToken, setVerifiedToken] = useState<string | null>(null);
  const isWelcomePage = pathname === '/admin/welcome';
  const verified = hydrated && Boolean(token) && verifiedToken === token;

  useEffect(() => {
    if (!hydrated) return;
    if (!token) {
      router.replace('/admin/login');
      return;
    }
    let active = true;
    void fetchUser().then(() => {
      if (active) setVerifiedToken(token);
    }).catch(() => {
      if (active) {
        logout();
        router.replace('/admin/login');
      }
    });
    return () => { active = false; };
  }, [hydrated, token, fetchUser, logout, router]);

  useEffect(() => {
    if (verified && user && !user.bound_username && !isWelcomePage) router.replace('/admin/welcome');
  }, [verified, user, isWelcomePage, router]);

  if (!verified || !user || (!user.bound_username && !isWelcomePage)) return <AdminWorkspaceSkeleton />;
  return <>{children}</>;
}
