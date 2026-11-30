"use client";

import { closestCenter, DndContext, DragOverlay, KeyboardSensor, MouseSensor, TouchSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { arrayMove, rectSortingStrategy, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowDown, ArrowRight, ArrowUp, ArrowUpRight, Check, ChevronDown, Clock3, Copy, Ellipsis, Eye, EyeOff, GripVertical, ImageIcon, LayoutGrid, List, Pencil, Plus, Search, Sparkles, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { deleteProject, fetchProject, fetchProjects, fetchWorkspaceActivity, reorderProjects, resolveUploadedAssetUrl, updateProject, type WorkspaceActivity } from '@/lib/api';
import { CANONICAL_SITE_ORIGIN, getPathBasedPortfolioUrl, getPortfolioSiteUrl } from '@/lib/site-domain';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/useAuthStore';
import type { Project } from '@/types/store';
import { useAdminSearch } from './AdminWorkspace';
import { AgentWorkspaceCard, WorkspaceHeading } from './WorkspaceUI';
import { AdminCardSkeletons, SkeletonBlock } from './AdminSkeleton';
import { FALLBACK_PREVIEW_IMAGE, mapProjectFromApi } from './admin-records';
import { describeActivity, formatWorkspaceDate } from './workspace-format';
import styles from './AdminWorkspace.module.css';

type Visibility = 'all' | 'public' | 'draft' | 'hidden';
const tabs: { key: Visibility; label: string }[] = [
  { key: 'all', label: '全部作品' }, { key: 'public', label: '已公开' },
  { key: 'draft', label: '草稿' }, { key: 'hidden', label: '已隐藏' },
];
const projectTints = ['blue', 'purple', 'emerald', 'orange', 'cyan', 'indigo'] as const;
const dateValue = (value: string) => Date.parse(value) || 0;

function imageFor(project: Project) {
  const item = project.screenshots?.[0]?.url || project.previewImage;
  return item && item !== FALLBACK_PREVIEW_IMAGE ? resolveUploadedAssetUrl(item) : '';
}

function ProjectImage({ src, sizes }: { src: string; sizes: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return <span className="grid size-full place-items-center text-muted-foreground"><ImageIcon className="size-6" /></span>;
  return <Image src={src} alt="" fill unoptimized sizes={sizes} className="object-cover" onError={() => setFailed(true)} />;
}

interface SortableCardProps {
  project: Project;
  tint: (typeof projectTints)[number];
  disabled: boolean;
  children: (handle: ReactNode) => ReactNode;
}

function SortableProjectCard({ project, tint, disabled, children }: SortableCardProps) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: project.id, disabled });
  const handle = (
    <Button
      {...attributes}
      {...listeners}
      ref={setActivatorNodeRef}
      type="button"
      size="icon"
      variant="ghost"
      disabled={disabled}
      className={cn('size-6 shrink-0', styles.dragHandle)}
      aria-label={'拖拽排序 ' + project.name}
      data-project-control
    >
      <GripVertical className="size-4" />
    </Button>
  );

  return <article
    ref={setNodeRef}
    className={cn(styles.panel, styles.projectCard, !disabled && styles.sortableCard, isDragging && styles.dropPlaceholder)}
    data-project-tint={tint}
    data-drop-placeholder={isDragging || undefined}
    style={{ transform: CSS.Translate.toString(transform), transition }}
    onDragStart={event => event.preventDefault()}
    onMouseDown={event => {
      if (!(event.target instanceof Element) || !event.target.closest('[data-project-control]')) listeners?.onMouseDown?.(event);
    }}
  >
    {children(handle)}
  </article>;
}

interface Draft { name?: string; description?: string; lastSaved?: string }

export function AdminDashboard() {
  const username = useAuthStore(state => state.user?.bound_username ?? '');
  const token = useAuthStore(state => state.token);
  const { query, setQuery } = useAdminSearch();
  const [items, setItems] = useState<Project[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [activity, setActivity] = useState<WorkspaceActivity | null>();
  const [activityError, setActivityError] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [draggedId, setDraggedId] = useState<string>();
  const [visibility, setVisibility] = useState<Visibility>('all');
  const [category, setCategory] = useState('all');
  const [sort, setSort] = useState('display');
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [origin, setOrigin] = useState(CANONICAL_SITE_ORIGIN);
  const [refresh, setRefresh] = useState(0);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 160, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  useEffect(() => { setOrigin(window.location.origin); }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 2400);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    let active = true;
    if (!token || !username) return;
    fetchProjects(username, token).then(({ data }) => { if (active) setItems(Array.isArray(data) ? data.map((record: unknown, index) => mapProjectFromApi(record, index)) : []); })
      .catch((issue: unknown) => { if (active) setError(issue instanceof Error ? issue.message : '作品加载失败'); })
      .finally(() => { if (active) setLoading(false); });
    fetchWorkspaceActivity(username, token, { limit: 1 }).then(({ data }) => {
      if (active) { setActivity(data[0] ?? null); setActivityError(false); }
    }).catch(() => { if (active) setActivityError(true); });
    try {
      const saved = localStorage.getItem('project-draft');
      setDraft(saved ? JSON.parse(saved) : null);
    } catch { setDraft(null); }
    return () => { active = false; };
  }, [token, username, refresh]);

  const publicCount = items.filter(item => !item.hidden).length;
  const counts = { all: items.length + Number(Boolean(draft)), public: publicCount, draft: Number(Boolean(draft)), hidden: items.length - publicCount };
  const categories = [...new Set(items.map(item => item.category).filter(value => value !== 'general'))].sort();
  const needle = query.trim().toLowerCase();
  const showDraft = Boolean(draft) && (visibility === 'all' || visibility === 'draft') && category === 'all' &&
    (!needle || [draft?.name, draft?.description].join(' ').toLowerCase().includes(needle));
  const projects = useMemo(() => {
    const filtered = items.filter(project =>
      (visibility === 'all' || (visibility === 'public' && !project.hidden) || (visibility === 'hidden' && project.hidden)) &&
      (category === 'all' || project.category === category) &&
      [project.name, project.description, project.category, ...(project.techStacks ?? []), ...(project.tags ?? [])].join(' ').toLowerCase().includes(needle));
    if (sort === 'name') return filtered.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
    if (sort === 'updated') return filtered.sort((a, b) => dateValue(b.updatedAt) - dateValue(a.updatedAt));
    return filtered;
  }, [items, visibility, category, needle, sort]);

  const draggedIndex = items.findIndex(item => item.id === draggedId);
  const draggedProject = items[draggedIndex];

  if (!username) return null;
  const site = getPortfolioSiteUrl(username, origin);
  const pathBased = getPathBasedPortfolioUrl(username, origin);
  const visibleSite = (url: string) => url.replace(/^https?:\/\//, '');

  async function saveProjectOrder(ordered: Project[]) {
    if (!token || busy) return;
    const previousItems = items;
    const previousSort = sort;
    setBusy(true);
    setError('');
    setNotice('');
    setItems(ordered);
    setSort('display');
    try {
      await reorderProjects(username, ordered.map((item, order) => ({ id: item.id, order })), token);
      setNotice('展示顺序已保存');
      setRefresh(value => value + 1);
    } catch (issue) {
      setItems(previousItems);
      setSort(previousSort);
      setError(issue instanceof Error ? issue.message : '排序保存失败，请重试');
    } finally {
      setBusy(false);
    }
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    setDraggedId(undefined);
    if (!over || active.id === over.id) return;
    const from = projects.findIndex(item => item.id === active.id);
    const to = projects.findIndex(item => item.id === over.id);
    if (from < 0 || to < 0) return;
    const nextVisible = arrayMove(projects, from, to);
    const visibleIds = new Set(projects.map(item => item.id));
    let index = 0;
    // A filtered reorder only fills positions already occupied by those works.
    void saveProjectOrder(items.map(item => visibleIds.has(item.id) ? nextVisible[index++] : item));
  }

  async function changeProject(project: Project, action: 'remove' | 'visibility') {
    if (!token || busy) return;
    if (action === 'remove' && !window.confirm('确定删除作品「' + project.name + '」？')) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (action === 'remove') {
        await deleteProject(username, project.id, token);
        setItems(current => current.filter(item => item.id !== project.id));
      } else if (action === 'visibility') {
        const { data } = await fetchProject(username, project.id, token);
        await updateProject(username, project.id, { ...data, hidden: !project.hidden }, token);
        setItems(current => current.map(item => item.id === project.id ? { ...item, hidden: !item.hidden } : item));
      }
      setRefresh(value => value + 1);
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : '操作失败，请重试');
    } finally {
      setBusy(false);
    }
  }

  async function copyLink(url: string) {
    try { await navigator.clipboard.writeText(url); setNotice('已复制地址'); }
    catch { setError('无法复制，请打开链接后复制地址。'); }
  }

  return <>
    <WorkspaceHeading title="作品" count={loading ? undefined : counts.all} description="整理每一次创造，让作品被看见。" actions={<>
      <Button asChild variant="outline"><a href={site} target="_blank" rel="noreferrer">预览站点 <ArrowUpRight /></a></Button>
      <Button asChild><Link href="/admin/projects/create"><Plus /> 新建作品</Link></Button>
    </>} />
    <div className={styles.dashboardPromos} data-tour="quick-actions">
      <section className={cn(styles.panel, styles.siteCard)} data-tour="site-banner">
        <div className="min-w-0 space-y-1">
          <h2 className="font-semibold">你的公开作品集</h2>
          <a className={styles.siteUrl} href={site} target="_blank" rel="noreferrer" aria-label={'独立站点地址 ' + visibleSite(site)}>
            {visibleSite(site)} <ArrowUpRight className="size-3.5 shrink-0" />
          </a>
          <div className={styles.siteSub}><span className="text-muted-foreground">主站地址</span><a href={pathBased} target="_blank" rel="noreferrer" className="font-medium">{visibleSite(pathBased)}</a></div>
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><span className="size-2 rounded-full bg-emerald-600" /> 已上线</p>
        </div>
        <a href={site} target="_blank" rel="noreferrer" className={styles.miniSite} aria-label="预览公开作品集">
          <div className={styles.miniChrome}><span /><span /><span /></div>
          <div className="px-2 pt-1.5 pb-2">
            <strong className="mb-1.5 block text-[11px]">{username}</strong>
            <div className="grid grid-cols-3 gap-1">
              {loading ? [0, 1, 2].map(index => <div key={index} className={styles.cover}><SkeletonBlock className="size-full" /></div>) :
                items.filter(item => !item.hidden).slice(0, 3).map(item => <span key={item.id} className={styles.cover}><ProjectImage key={imageFor(item)} src={imageFor(item)} sizes="100px" /></span>)}
            </div>
          </div>
        </a>
      </section>
      <AgentWorkspaceCard />
    </div>
    <section aria-label="作品列表">
      <div className={styles.filters} data-tour="stats-grid">
        <div className="flex flex-wrap gap-1 sm:gap-3">
          {tabs.map(({ key, label }) => <button key={key} type="button" className={styles.filterTab} aria-pressed={visibility === key} onClick={() => setVisibility(key)}>
            {label} {!loading && <span className="font-normal text-muted-foreground">{counts[key]}</span>}
          </button>)}
        </div>
        <div className="flex rounded-md border bg-card p-0.5">
          <Button size="icon" className="size-8" variant={view === 'grid' ? 'secondary' : 'ghost'} aria-label="卡片视图" aria-pressed={view === 'grid'} onClick={() => setView('grid')}><LayoutGrid /></Button>
          <Button size="icon" className="size-8" variant={view === 'list' ? 'secondary' : 'ghost'} aria-label="列表视图" aria-pressed={view === 'list'} onClick={() => setView('list')}><List /></Button>
        </div>
      </div>
      <div className="my-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <label className={cn(styles.search, 'w-48 md:w-72')}><Search className="size-4 shrink-0" /><input value={query} onChange={event => setQuery(event.target.value)} placeholder="搜索名称、描述或技术栈…" aria-label="按名称、描述或技术栈搜索" /></label>
          <label className="relative">
            <select value={category} aria-label="作品分类" onChange={event => setCategory(event.target.value)} className="h-9 appearance-none rounded-md border bg-card px-3 pr-7 text-sm">
              <option value="all">分类</option>{categories.map(value => <option key={value}>{value}</option>)}
            </select><ChevronDown className="pointer-events-none absolute top-3 right-2 size-3" />
          </label>
          <label className="relative">
            <select value={sort} aria-label="作品排序" onChange={event => setSort(event.target.value)} className="h-9 appearance-none rounded-md border bg-card px-3 pr-7 text-sm">
              <option value="updated">最近更新</option><option value="display">展示顺序</option><option value="name">按名称</option>
            </select><ChevronDown className="pointer-events-none absolute top-3 right-2 size-3" />
          </label>
        </div>
        <Button asChild variant="outline"><Link href="/admin/agent"><Sparkles /> 通过 Agent 导入 <ArrowUpRight /></Link></Button>
      </div>
      {error && <div className="mb-3 flex flex-wrap items-center gap-3 rounded-md border bg-card p-3 text-sm text-destructive" role="alert">{error}<Button variant="outline" size="sm" onClick={() => { setError(''); setLoading(true); setRefresh(value => value + 1); }}>重试</Button></div>}
      <div role="status" className="pointer-events-none fixed inset-x-3 bottom-4 z-30 flex justify-end sm:inset-x-6">
        {notice && <p className={cn(styles.panel, 'px-3 py-2 text-sm shadow-md')}>{notice}</p>}
      </div>
      {loading && <p className="sr-only" role="status">正在加载作品…</p>}
      {!loading && projects.length === 0 && !showDraft && <p className={cn(styles.panel, 'p-8 text-center text-sm text-muted-foreground')}>没有符合条件的作品</p>}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={({ active }) => setDraggedId(String(active.id))}
        onDragCancel={() => setDraggedId(undefined)}
        onDragEnd={onDragEnd}
      >
        <SortableContext items={projects.map(project => project.id)} strategy={view === 'grid' ? rectSortingStrategy : verticalListSortingStrategy}>
      <div className={view === 'grid' ? styles.grid : styles.projectList}>
        {loading && <AdminCardSkeletons />}
        {!loading && projects.map(project => {
          const edit = '/admin/projects/' + encodeURIComponent(project.id) + '/edit';
          const publicUrl = pathBased + '/' + encodeURIComponent(project.id);
          const index = items.findIndex(item => item.id === project.id);
          return <SortableProjectCard key={project.id} project={project} tint={projectTints[index % projectTints.length]} disabled={busy || !token || projects.length < 2}>{handle => <>
            <Link href={edit} className={styles.cover} aria-label={'编辑 ' + project.name}><ProjectImage key={imageFor(project)} src={imageFor(project)} sizes="(max-width: 650px) 50vw, 280px" /></Link>
            <div className="min-w-0">
              <div className="flex items-start gap-1 px-0.5 pt-2">
                {handle}
                <div className="min-w-0">
                  <Link href={edit} className="block break-words font-semibold hover:text-muted-foreground">{project.name}</Link>
                  <p className="line-clamp-1 text-xs text-muted-foreground">{project.description}</p>
                </div>
              </div>
              <div className="flex items-center justify-between gap-1">
                <p className="flex flex-wrap items-center gap-1 text-[11px] text-muted-foreground">
                  <span className={cn('size-1.5 rounded-full', project.hidden ? 'bg-muted-foreground' : 'bg-emerald-600')} />
                  <span className={project.hidden ? '' : 'font-medium text-emerald-800 dark:text-emerald-300'}>{project.hidden ? '已隐藏' : '已公开'}</span>
                  <span className="hidden xl:inline"> · {formatWorkspaceDate(project.updatedAt)}</span>
                </p>
                <div className="flex items-center" data-project-control>
                  <Button asChild size="icon" className="size-8" variant="ghost" aria-label={'编辑 ' + project.name}><Link href={edit}><Pencil /></Link></Button>
                  <Button asChild size="icon" className="size-8" variant="ghost" aria-label={'预览 ' + project.name}><a href={publicUrl} target="_blank" rel="noreferrer"><ArrowUpRight /></a></Button>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild><Button size="icon" className="size-8" variant="ghost" disabled={busy} aria-label={'更多操作 ' + project.name}><Ellipsis /></Button></DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => void copyLink(publicUrl)}><Copy /> 复制作品链接</DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => void changeProject(project, 'visibility')}>{project.hidden ? <Eye /> : <EyeOff />}{project.hidden ? '在列表显示' : '从列表隐藏'}</DropdownMenuItem>
                      <DropdownMenuItem disabled={index < 1} onSelect={() => void saveProjectOrder(arrayMove(items, index, index - 1))}><ArrowUp /> 展示顺序上移</DropdownMenuItem>
                      <DropdownMenuItem disabled={index >= items.length - 1} onSelect={() => void saveProjectOrder(arrayMove(items, index, index + 1))}><ArrowDown /> 展示顺序下移</DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onSelect={() => void changeProject(project, 'remove')} className="text-destructive"><Trash2 /> 删除作品</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
            </div>
          </>}</SortableProjectCard>;
        })}
        {showDraft && <article className={cn(styles.panel, styles.projectCard)}>
          <Link href="/admin/projects/create" className={styles.cover} aria-label="继续编辑草稿"><ProjectImage src="" sizes="260px" /></Link>
          <div className="min-w-0 px-1 pt-2">
            <Link href="/admin/projects/create" className="font-semibold hover:text-muted-foreground">{draft?.name || '未命名草稿'}</Link>
            <p className="line-clamp-1 text-xs text-muted-foreground">{draft?.description || '保存在此浏览器，可继续编辑。'}</p>
            <span className="mt-1 inline-block text-xs text-amber-700 dark:text-amber-300">草稿{draft?.lastSaved ? ' · ' + formatWorkspaceDate(draft.lastSaved) : ''}</span>
          </div>
        </article>}
      </div>
        </SortableContext>
        <DragOverlay dropAnimation={null}>
          {draggedProject && <div aria-hidden="true" className={view === 'list' ? styles.projectList : undefined}>
            <div className={cn(styles.panel, styles.projectCard, styles.draggingCard)} data-project-tint={projectTints[draggedIndex % projectTints.length]}>
              <span className={styles.cover}><ProjectImage src={imageFor(draggedProject)} sizes="280px" /></span>
              <div className="min-w-0 px-1 pt-2">
                <p className="break-words font-semibold">{draggedProject.name}</p>
                <p className="line-clamp-1 text-xs text-muted-foreground">{draggedProject.description}</p>
              </div>
            </div>
          </div>}
        </DragOverlay>
      </DndContext>
    </section>
    <footer className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs">
      <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
        <strong className="text-foreground">最近操作</strong>
        {activity === undefined && !activityError ? <SkeletonBlock className="h-3 w-24" /> :
          activity ? <><Check className="size-4 text-emerald-600" />{describeActivity(activity)}<span>· {formatWorkspaceDate(activity.created_at)}</span></> :
          <><Clock3 className="size-4" />{activityError ? '操作记录暂不可用' : '暂无操作记录'}</>}
      </div>
      <Button variant="ghost" size="sm" asChild><Link href="/admin/activity">查看记录 <ArrowRight /></Link></Button>
    </footer>
  </>;
}
