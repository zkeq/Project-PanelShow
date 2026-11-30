"use client";

import { Activity, ArrowLeft, Clock3, ImageIcon, LayoutGrid, Settings2, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { fetchWorkspaceActivity, type WorkspaceActivity } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/useAuthStore';
import { WorkspaceHeading } from './WorkspaceUI';
import { AdminRowsSkeleton } from './AdminSkeleton';
import { activityKinds, describeActivity, formatWorkspaceDate } from './workspace-format';
import styles from './AdminWorkspace.module.css';

const icons = { project: LayoutGrid, timeline: Activity, media: ImageIcon, settings: Settings2 };

export function AdminActivity() {
  const username = useAuthStore(state => state.user?.bound_username ?? '');
  const token = useAuthStore(state => state.token);
  const [filter, setFilter] = useState<WorkspaceActivity['kind'] | undefined>();
  const [items, setItems] = useState<WorkspaceActivity[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token || !username) return;
    const controller = new AbortController();
    fetchWorkspaceActivity(username, token, { kind: filter, signal: controller.signal })
      .then(result => { setItems(result.data); setNext(result.next); })
      .catch((issue: Error) => { if (!controller.signal.aborted) setError(issue.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [username, token, filter]);

  async function loadMore() {
    if (!token || next === null || more) return;
    setMore(true);
    setError('');
    try {
      const result = await fetchWorkspaceActivity(username, token, { kind: filter, before: next });
      setItems(current => [...current, ...result.data]);
      setNext(result.next);
    } catch (issue) { setError(issue instanceof Error ? issue.message : '加载失败'); }
    finally { setMore(false); }
  }

  return <div className={styles.sectionFrame}>
    <WorkspaceHeading title="操作记录" description="按时间查看本站点的作品、动态、媒体和设置变更。" actions={
      <Button variant="outline" asChild><Link href="/admin"><ArrowLeft /> 返回作品</Link></Button>
    } />
    <div className={styles.filters}>
      <div className="flex flex-wrap gap-1 sm:gap-3">
        {[undefined, ...Object.keys(activityKinds) as WorkspaceActivity['kind'][]].map(kind => <button key={kind ?? 'all'} type="button" className={styles.filterTab}
          aria-pressed={kind === filter} disabled={more} onClick={() => { if (kind !== filter) { setLoading(true); setError(''); setFilter(kind); } }}>
          {kind ? activityKinds[kind] : '全部操作'}
        </button>)}
      </div>
    </div>
    {error && <p role="alert" className="my-3 rounded-md border bg-card p-3 text-sm text-destructive">{error}</p>}
    {loading ? <AdminRowsSkeleton label="正在加载操作记录" className="mt-4" /> : items.length === 0 ?
      <div className={cn(styles.panel, 'mt-4 p-7 text-center text-sm text-muted-foreground')}><Clock3 className="mx-auto mb-2 size-5" />暂无操作记录</div> :
      <ol className={cn(styles.panel, 'mt-4 divide-y')}>
        {items.map(item => {
          const Icon = icons[item.kind];
          return <li key={item.id} className="flex min-w-0 items-start gap-3 p-3 sm:p-4">
            <span className="grid size-8 shrink-0 place-items-center rounded-md border bg-muted"><Icon className="size-4" /></span>
            <div className="min-w-0 flex-1"><p className="break-words text-sm font-medium">{describeActivity(item)}</p>
              <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">{activityKinds[item.kind]} · {item.source === 'agent' ? <><Sparkles className="size-3" /> Agent</> : '管理后台'}</p></div>
            <time className="shrink-0 text-xs text-muted-foreground" dateTime={item.created_at}>{formatWorkspaceDate(item.created_at)}</time>
          </li>;
        })}
      </ol>}
    {!loading && next !== null && <Button variant="outline" className="mt-4" disabled={more} onClick={() => void loadMore()}>{more ? '加载中…' : '加载更多'}</Button>}
  </div>;
}
