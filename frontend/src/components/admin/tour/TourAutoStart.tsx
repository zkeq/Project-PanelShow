'use client';

import { useEffect, useRef } from 'react';
import { dismissAgentOnboarding, fetchAgentOnboarding } from '@/lib/api';
import { useAuthStore } from '@/store/useAuthStore';
import { useTourStore } from './useTourStore';

export function TourAutoStart() {
  const token = useAuthStore(state => state.token);
  const username = useAuthStore(state => state.user?.bound_username);
  const active = useTourStore(state => state.active);
  const startedFor = useRef<string | null>(null);

  useEffect(() => {
    if (!token || !username || window.self !== window.top) return;

    const controller = new AbortController();
    void fetchAgentOnboarding(token, controller.signal).then(({ show }) => {
      const tour = useTourStore.getState();
      if (show && !controller.signal.aborted && !tour.active) {
        startedFor.current = token;
        tour.start();
      }
    }).catch(() => undefined);
    return () => controller.abort();
  }, [token, username]);

  useEffect(() => {
    if (!token || active || startedFor.current !== token) return;
    startedFor.current = null;
    void dismissAgentOnboarding(token).catch(() => undefined);
  }, [active, token]);

  return null;
}
