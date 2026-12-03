'use client';

import { ArrowUpRight, Check, Copy, EyeOff, LayoutGrid, Link2, ListChecks, Pencil, Search, Unlink } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { createPortfolioShare, fetchProjects, listPortfolioShares, revokePortfolioShare, updatePortfolioShare, type PortfolioShare } from '@/lib/api';
import { getPortfolioSharePath, getPortfolioSiteUrl } from '@/lib/site-domain';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/useAuthStore';
import type { Project } from '@/types/store';
import { AdminRowsSkeleton } from './AdminSkeleton';
import { WorkspaceHeading } from './WorkspaceUI';
import { mapProjectFromApi } from './admin-records';
import { formatWorkspaceDate } from './workspace-format';
import styles from './AdminWorkspace.module.css';

export function AdminPortfolioShares() {
  const username = useAuthStore(state => state.user?.bound_username ?? '');
  const token = useAuthStore(state => state.token);
  const [projects, setProjects] = useState<Project[]>([]);
  const [links, setLinks] = useState<PortfolioShare[]>([]);
  const [mode, setMode] = useState<'all' | 'selected'>('all');
  const [editing, setEditing] = useState<string>();
  const [selected, setSelected] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!token || !username) return;
    const controller = new AbortController();
    Promise.all([fetchProjects(username, token), listPortfolioShares(username, token, controller.signal)])
      .then(([items, shares]) => {
        if (controller.signal.aborted) return;
        setProjects(Array.isArray(items.data) ? items.data.map(mapProjectFromApi) : []);
        setLinks(shares.data);
      })
      .catch((issue: unknown) => {
        if (!controller.signal.aborted) setLoadError(issue instanceof Error ? issue.message : '读取分享数据失败');
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [attempt, token, username]);

  const needle = search.trim().toLowerCase();
  const matching = projects.filter(project => project.name.toLowerCase().includes(needle));
  const hiddenCount = projects.filter(project => project.hidden).length;
  const projectNames = new Map(projects.map(project => [project.id, project.name]));
  const selectedIds = new Set(selected);
  const allMatchingSelected = matching.length > 0 && matching.every(project => selectedIds.has(project.id));

  function toggleProject(id: string) {
    setSelected(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]);
  }

  function toggleMatching() {
    const matchingIds = new Set(matching.map(project => project.id));
    setSelected(current => allMatchingSelected
      ? current.filter(id => !matchingIds.has(id))
      : [...new Set([...current, ...matchingIds])]);
  }

  function resetForm() {
    setEditing(undefined);
    setMode('all');
    setSelected([]);
    setSearch('');
  }

  function edit(link: PortfolioShare) {
    setEditing(link.token);
    setMode(link.project_ids === null ? 'all' : 'selected');
    setSelected(link.project_ids?.filter(id => projectNames.has(id)) ?? []);
    setSearch('');
    setError('');
    setNotice('');
    form.current?.focus({ preventScroll: true });
    form.current?.scrollIntoView({ block: 'start' });
  }

  function shareUrl(link: PortfolioShare) {
    const site = getPortfolioSiteUrl(username, window.location.origin);
    return new URL(getPortfolioSharePath(link.token), site).href;
  }

  async function save() {
    if (!token || busy || (mode === 'selected' && selected.length === 0)) return;
    setBusy('save');
    setNotice('');
    setError('');
    try {
      const projectIds = mode === 'all' ? null : selected;
      if (editing) {
        const share = await updatePortfolioShare(username, token, editing, projectIds);
        setLinks(current => current.map(item => item.token === share.token ? share : item));
        resetForm();
        setNotice('分享范围已更新');
      } else {
        const share = await createPortfolioShare(username, token, projectIds);
        setLinks(current => [share, ...current]);
        setNotice('分享链接已生成');
      }
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : '保存分享失败');
    } finally {
      setBusy('');
    }
  }

  async function copy(link: PortfolioShare) {
    setError('');
    setNotice('');
    try {
      await navigator.clipboard.writeText(shareUrl(link));
      setNotice('分享链接已复制');
    } catch {
      setError('复制失败，请选中对应的分享地址手动复制。');
    }
  }

  async function revoke(link: PortfolioShare) {
    if (!token || busy || !window.confirm('撤销后，此分享链接将失效。确定撤销？')) return;
    setBusy(link.token);
    setError('');
    setNotice('');
    try {
      await revokePortfolioShare(username, token, link.token);
      setLinks(current => current.filter(item => item.token !== link.token));
      if (editing === link.token) resetForm();
      setNotice('分享链接已撤销');
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : '撤销链接失败');
    } finally {
      setBusy('');
    }
  }

  return (
    <div className={styles.sectionFrame}>
      <WorkspaceHeading title="分享作品集" description="把完整作品集或你挑选的作品发给指定的人。" />
      {loading ? <AdminRowsSkeleton label="正在加载分享作品集" /> : loadError ? (
        <div role="alert" className={cn(styles.panel, 'flex flex-wrap items-center gap-3 p-4 text-sm text-destructive')}>
          {loadError}
          <Button variant="outline" onClick={() => { setLoading(true); setLoadError(''); setAttempt(value => value + 1); }}>重试</Button>
        </div>
      ) : (
        <>
          <div aria-live="polite" className="mb-4 empty:hidden">
            {notice && <p className="flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm"><Check className="size-4 text-emerald-600" />{notice}</p>}
            {error && <p role="alert" className="rounded-md border bg-card px-3 py-2 text-sm text-destructive">{error}</p>}
          </div>
          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
            <form
              ref={form}
              tabIndex={-1}
              aria-labelledby="portfolio-share-form-title"
              className={cn(styles.panel, 'scroll-mt-16 space-y-4 p-4 sm:p-5')}
              onSubmit={event => { event.preventDefault(); void save(); }}
            >
              <h2 id="portfolio-share-form-title" className="text-lg font-semibold">{editing ? '编辑分享' : '新建分享'}</h2>
              <fieldset className="space-y-2" disabled={Boolean(busy)}>
                <legend className="mb-2 text-sm font-medium">分享范围</legend>
                <label className={cn('flex cursor-pointer items-start gap-3 rounded-lg border p-3', mode === 'all' && 'border-primary/50 bg-muted/50')}>
                  <LayoutGrid className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 text-sm">
                    <strong className="block">全部作品</strong>
                    <span className="mt-1 block text-xs text-muted-foreground">包含隐藏作品 · 共 {projects.length} 个，隐藏 {hiddenCount} 个</span>
                  </span>
                  <input type="radio" name="share-scope" checked={mode === 'all'} onChange={() => setMode('all')} className="mt-0.5 size-4 accent-foreground" />
                </label>
                <label className={cn('flex cursor-pointer items-start gap-3 rounded-lg border p-3', mode === 'selected' && 'border-primary/50 bg-muted/50')}>
                  <ListChecks className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 text-sm">
                    <strong className="block">指定作品</strong>
                    <span className="mt-1 block text-xs text-muted-foreground">可同时勾选多件作品，放在同一个链接里</span>
                  </span>
                  <input type="radio" name="share-scope" checked={mode === 'selected'} onChange={() => setMode('selected')} className="mt-0.5 size-4 accent-foreground" />
                </label>
              </fieldset>

              {mode === 'selected' && (
                <div className="space-y-2">
                  <label className="relative block">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
                    <Input aria-label="搜索待分享作品" className="pl-9" placeholder="按作品名称搜索" disabled={Boolean(busy)} value={search} onChange={event => setSearch(event.target.value)} />
                  </label>
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <p className="text-xs text-muted-foreground" aria-live="polite">已选 {selected.length} 个作品</p>
                    <div className="flex flex-wrap gap-1">
                      <Button type="button" size="sm" variant="ghost" disabled={Boolean(busy) || matching.length === 0} onClick={toggleMatching}>
                        {allMatchingSelected ? '取消当前结果' : '全选当前结果'}
                      </Button>
                      <Button type="button" size="sm" variant="ghost" disabled={Boolean(busy) || selected.length === 0} onClick={() => setSelected([])}>清空选择</Button>
                    </div>
                  </div>
                  <div className="max-h-64 divide-y overflow-y-auto rounded-md border">
                    {matching.map(project => (
                      <label key={project.id} className="flex cursor-pointer items-center gap-2.5 px-3 py-2.5 hover:bg-muted/50">
                        <input type="checkbox" className="size-4 shrink-0 accent-foreground" disabled={Boolean(busy)} checked={selectedIds.has(project.id)} onChange={() => toggleProject(project.id)} />
                        <span className="min-w-0 flex-1 truncate text-sm font-medium">{project.name}</span>
                        <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                          {project.hidden && <EyeOff className="size-3" />}{project.hidden ? '隐藏' : '公开'}
                        </span>
                      </label>
                    ))}
                    {matching.length === 0 && <p className="p-4 text-sm text-muted-foreground">{search ? '没有匹配的作品' : '暂无作品'}</p>}
                  </div>
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={Boolean(busy) || (mode === 'selected' && selected.length === 0)}>
                  <Link2 /> {busy === 'save' ? '保存中…' : editing ? '保存分享范围' : '生成分享链接'}
                </Button>
                {editing && <Button type="button" variant="outline" disabled={Boolean(busy)} onClick={resetForm}>取消编辑</Button>}
              </div>
            </form>
            <section className={cn(styles.panel, 'p-4 sm:p-5')}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold">管理分享链接</h2>
                <p className="text-xs text-muted-foreground">{links.length} 条有效链接</p>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">持有链接的人可以直接浏览所分享的作品。</p>
              {links.length === 0 ? (
                <div className="mt-4 rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">暂无分享链接</div>
              ) : (
                <ul className="mt-4 space-y-3">
                  {links.map(link => (
                    <li key={link.token} className={cn('space-y-2 rounded-lg border p-3', editing === link.token && 'border-primary/50')}>
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h3 className="text-sm font-semibold">{link.project_ids === null ? '全部作品' : `指定作品 · ${link.project_ids.length} 个`}</h3>
                        <time className="text-xs text-muted-foreground" dateTime={link.created_at}>{formatWorkspaceDate(link.created_at)}</time>
                      </div>
                      {link.project_ids && (
                        <p className="line-clamp-2 text-xs text-muted-foreground">
                          {link.project_ids.map(id => projectNames.get(id) ?? '已删除的作品').join('、')}
                        </p>
                      )}
                      <Input aria-label="分享地址" value={shareUrl(link)} readOnly data-clarity-mask="true" onFocus={event => event.currentTarget.select()} />
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" variant="outline" onClick={() => void copy(link)}><Copy /> 复制</Button>
                        <Button size="sm" variant="outline" onClick={() => window.open(shareUrl(link), '_blank', 'noopener,noreferrer')}><ArrowUpRight /> 打开</Button>
                        <Button size="sm" variant="outline" disabled={Boolean(busy) || editing === link.token} onClick={() => edit(link)}><Pencil /> 编辑</Button>
                        <Button size="sm" variant="ghost" className="text-destructive" disabled={Boolean(busy)} onClick={() => void revoke(link)}><Unlink /> {busy === link.token ? '撤销中…' : '撤销'}</Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
