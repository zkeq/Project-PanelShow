'use client';

import { createContext, useContext, useSyncExternalStore, type ReactNode } from 'react';
import { getPortfolioPath, getPortfolioUsername } from '@/lib/site-domain';

// A document's hostname stays fixed through client-side navigation.
const subscribeToHostname = () => () => {};
const getBrowserHostname = () => window.location.hostname;
const getServerHostname = () => '';
const ShareHomeContext = createContext<string | null>(null);

export function PortfolioShareNavigation({ path, children }: { path: string; children: ReactNode }) {
  return <ShareHomeContext.Provider value={path}>{children}</ShareHomeContext.Provider>;
}

export function usePortfolioShareHomePath() {
  return useContext(ShareHomeContext);
}

export function usePortfolioHomePath(username: string): string {
  const sharePath = usePortfolioShareHomePath();
  const hostname = useSyncExternalStore(subscribeToHostname, getBrowserHostname, getServerHostname);
  return sharePath ?? (getPortfolioUsername(hostname) === username ? '/' : getPortfolioPath(username));
}

export function usePortfolioProjectPath(username: string, projectId: string): string {
  const sharePath = usePortfolioShareHomePath();
  const basePath = sharePath ? sharePath + '/project' : getPortfolioPath(username);
  return `${basePath}/${encodeURIComponent(projectId)}`;
}
