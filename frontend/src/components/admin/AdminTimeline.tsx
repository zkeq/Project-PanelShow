"use client";

import { Activity, ArrowUpRight, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { deleteTimeline, fetchTimeline } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/useAuthStore';
import type { TimelineItem } from '@/types/store';
import { WorkspaceHeading } from './WorkspaceUI';
import { AdminRowsSkeleton } from './AdminSkeleton';
import { mapTimelineItemFromApi } from './admin-records';
import { formatWorkspaceDate } from './workspace-format';
import styles from './AdminWorkspace.module.css';

const kinds: Record<TimelineItem['updateType'], string> = { feature: '功能更新', refactor: '重构', new: '新作品' };

export function AdminTimeline() {
  const username = useAuthStore(state => state.user?.bound_username ?? '');
  const token = useAuthStore(state => state.token);
  const [rows, setRows] = useState<TimelineItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');

  useEffect(() => {
    let active = true;
    if (!token || !username) return;
    fetchTimeline(username, token).then(({ data }) => {
      if (active) setRows(Array.isArray(data) ? data.map((row: unknown) => mapTimelineItemFromApi(row, username)) : []);
    }).catch((issue: Error) => { if (active) setError(issue.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [username, token]);

  const filtered = rows.filter(row => [row.project.name, row.project.description, row.changelog].join(' ').toLowerCase().includes(query.trim().toLowerCase()));

  async function remove(item: TimelineItem) {
    if (!token || busyId || !window.confirm('确定删除这条动态？')) return;
    setBusyId(item.id);
    setError('');
    try {
      await deleteTimeline(username, item.id, token);
      setRows(current => current.filter(row => row.id !== item.id));
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : '删除失败');
    } finally { setBusyId(''); }
  }

  return <div className={styles.sectionFrame}>
    <WorkspaceHeading title="动态" count={loading ? undefined : rows.length} description="记录版本更新、里程碑和作品进展。" actions={<>
      <Button variant="outline" asChild><Link href={'/project/' + encodeURIComponent(username) + '/timeline'} target="_blank" rel="noreferrer">预览时间线 <ArrowUpRight /></Link></Button>
      <Button asChild><Link href="/admin/dynamic?compose=1"><Plus /> 发布动态</Link></Button>
    </>} />
    <div className="my-4 border-b pb-3">
      <label className={styles.search}><Search className="size-4" /><input aria-label="搜索动态" placeholder="搜索动态" value={query} onChange={event => setQuery(event.target.value)} /></label>
    </div>
    {error && <p role="alert" className="mb-4 rounded-md border bg-card p-3 text-sm text-destructive">{error}</p>}
    {loading ? <AdminRowsSkeleton label="正在加载动态" /> : filtered.length === 0 ?
      <div className={cn(styles.panel, 'px-4 py-10 text-center text-sm text-muted-foreground')}>{query ? '没有找到匹配的动态' : '还没有发布动态'}</div> :
      <div className="space-y-3">
        {filtered.map(item => <article key={item.id} className="relative grid grid-cols-[auto_minmax(0,1fr)] gap-3 sm:gap-4">
          <div className="flex flex-col items-center">
            <div className="grid size-8 place-items-center rounded-full border bg-card"><Activity className="size-4" /></div>
            <span className="mt-2 h-full w-px bg-border" />
          </div>
          <div className={cn(styles.panel, 'min-w-0 p-3 sm:p-4')}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="mb-1 text-xs text-muted-foreground">{formatWorkspaceDate(item.publishedAt)} · {kinds[item.updateType]}</p>
                <h2 className="break-words font-semibold">{item.project.name}</h2>
              </div>
              <div className="flex gap-1">
                <Button asChild variant="ghost" size="icon" className="size-8" aria-label="编辑动态"><Link href={'/admin/dynamic?id=' + encodeURIComponent(item.id)}><Pencil /></Link></Button>
                <Button variant="ghost" size="icon" className="size-8" aria-label="删除动态" disabled={busyId === item.id} onClick={() => void remove(item)}><Trash2 /></Button>
              </div>
            </div>
            <p className="mt-2 line-clamp-3 whitespace-pre-line break-words text-sm text-muted-foreground">{item.project.description || item.changelog || '暂无动态说明'}</p>
          </div>
        </article>)}
      </div>}
  </div>;
}
