"use client";

import Image from 'next/image';
import { Archive, ArrowUpRight, Copy, ImageIcon, Pencil, RotateCcw, Search, Trash2, Upload } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { deleteWorkspaceMedia, fetchWorkspaceMedia, resolveUploadedAssetUrl, updateWorkspaceMedia, uploadWorkspaceMedia, type WorkspaceMedia } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/useAuthStore';
import { WorkspaceHeading } from './WorkspaceUI';
import { AdminCardSkeletons } from './AdminSkeleton';
import { formatWorkspaceDate } from './workspace-format';
import styles from './AdminWorkspace.module.css';

const mimeTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
const maxBytes = 64 * 1024 * 1024;
const categoryNames: Record<string, string> = {
  'media-library': '媒体库', 'agent-projects': 'Agent 上传', 'project-screenshots': '作品截图',
  timeline: '动态', avatars: '头像', wechat: '微信', images: '图片',
};

function fileSize(bytes: number) {
  if (!bytes) return '';
  if (bytes >= 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  return Math.ceil(bytes / 1024) + ' KB';
}

function AssetImage({ asset }: { asset: WorkspaceMedia }) {
  const [broken, setBroken] = useState(false);
  return broken ? <span className="grid size-full place-items-center text-muted-foreground"><ImageIcon /></span> :
    <Image src={resolveUploadedAssetUrl(asset.url)} alt="" fill unoptimized sizes="(max-width: 650px) 50vw, 260px" className="object-cover" onError={() => setBroken(true)} />;
}

export function AdminMedia() {
  const username = useAuthStore(state => state.user?.bound_username ?? '');
  const token = useAuthStore(state => state.token);
  const fileInput = useRef<HTMLInputElement>(null);
  const [assets, setAssets] = useState<WorkspaceMedia[]>([]);
  const [cursor, setCursor] = useState<number | null>(null);
  const [archived, setArchived] = useState(false);
  const [query, setQuery] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [loadedKey, setLoadedKey] = useState('');
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploadProgress, setUploadProgress] = useState('');
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [preview, setPreview] = useState<WorkspaceMedia>();
  const [renaming, setRenaming] = useState<WorkspaceMedia>();
  const [name, setName] = useState('');
  const [deleting, setDeleting] = useState<WorkspaceMedia>();
  const [deleteError, setDeleteError] = useState('');
  const requestKey = useMemo(() => JSON.stringify([username, archived, query, refresh]), [username, archived, query, refresh]);
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    if (!token || !username) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      fetchWorkspaceMedia(username, token, { archived, query, signal: controller.signal })
        .then(result => {
          setAssets(result.data);
          setCursor(result.next);
        }).catch((issue: Error) => { if (!controller.signal.aborted) setError(issue.message); })
        .finally(() => { if (!controller.signal.aborted) setLoadedKey(requestKey); });
    }, query ? 220 : 0);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [username, token, archived, query, requestKey]);

  async function loadMore() {
    if (!token || cursor === null || more) return;
    setMore(true);
    setError('');
    try {
      const result = await fetchWorkspaceMedia(username, token, { archived, query, offset: cursor });
      setAssets(current => [...new Map([...current, ...result.data].map(item => [item.id, item])).values()]);
      setCursor(result.next);
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : '加载失败');
    } finally { setMore(false); }
  }

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (!token || busy || files.length === 0) return;
    setBusy(true);
    setFeedback('');
    setError('');
    let count = 0;
    const failures: string[] = [];
    for (const [index, file] of files.entries()) {
      setUploadProgress('上传中 ' + (index + 1) + '/' + files.length);
      try {
        if (!mimeTypes.includes(file.type) || file.size === 0 || file.size > maxBytes) throw new Error('仅支持 64 MB 以内的 PNG、JPEG、WEBP 和 GIF');
        await uploadWorkspaceMedia(username, token, file);
        count++;
      } catch (issue) { failures.push(file.name + '：' + (issue instanceof Error ? issue.message : '上传失败')); }
    }
    if (count) {
      setArchived(false);
      setQuery('');
      setFeedback('已上传 ' + count + ' 张图片');
      setRefresh(value => value + 1);
    }
    if (failures.length) setError(failures.join('；'));
    setUploadProgress('');
    setBusy(false);
  }

  async function edit(asset: WorkspaceMedia, fields: { name?: string; archived?: boolean }) {
    if (!token || busy) return;
    setBusy(true);
    setError('');
    try {
      await updateWorkspaceMedia(username, token, asset.id, fields);
      setRenaming(undefined);
      setFeedback(fields.name ? '名称已更新' : fields.archived ? '图片已归档' : '图片已恢复');
      setRefresh(value => value + 1);
    } catch (issue) { setError(issue instanceof Error ? issue.message : '更新失败'); }
    finally { setBusy(false); }
  }

  async function remove(asset: WorkspaceMedia) {
    if (!token || busy) return;
    setBusy(true);
    setDeleteError('');
    setError('');
    try {
      await deleteWorkspaceMedia(username, token, asset.id);
      setAssets(current => current.filter(item => item.id !== asset.id));
      setDeleting(undefined);
      setFeedback('图片已永久删除');
      setRefresh(value => value + 1);
    } catch (issue) {
      setDeleteError(issue instanceof Error ? issue.message : '删除失败，请稍后重试');
    } finally { setBusy(false); }
  }

  async function copy(asset: WorkspaceMedia) {
    try {
      await navigator.clipboard.writeText(resolveUploadedAssetUrl(asset.url));
      setFeedback('已复制图片链接');
    } catch { setError('复制失败，请打开图片后复制地址。'); }
  }

  return <>
    <WorkspaceHeading title="媒体库" description="查看、上传和管理本站点的图片。" actions={
      <Button onClick={() => fileInput.current?.click()} disabled={busy}><Upload /> {uploadProgress || '上传图片'}</Button>
    } />
    <input ref={fileInput} className="hidden" multiple type="file" accept={mimeTypes.join(',')} aria-label="选择图片文件" onChange={event => void upload(event)} />
    <div className={styles.filters}>
      <div className="flex items-center gap-3">
        {[false, true].map(value => <button key={String(value)} type="button" className={styles.filterTab} aria-pressed={archived === value}
          disabled={more} onClick={() => { setArchived(value); setError(''); }}>{value ? '已归档' : '全部图片'}</button>)}
      </div>
      <label className={styles.search}><Search className="size-4" /><input aria-label="搜索媒体" placeholder="搜索图片名称或类别" maxLength={160} disabled={more} value={query} onChange={event => { setError(''); setQuery(event.target.value); }} /></label>
    </div>
    {error && <p role="alert" className="my-3 rounded-md border bg-card p-3 text-sm text-destructive">{error}</p>}
    {feedback && <p role="status" className="my-2 text-sm text-muted-foreground">{feedback}</p>}
    {loading ? <div role="status" aria-label="正在加载图片" className={cn(styles.grid, 'mt-4')}><AdminCardSkeletons /></div> : assets.length === 0 ?
      <div className={cn(styles.panel, 'mt-4 p-7 text-center text-sm text-muted-foreground')}><ImageIcon className="mx-auto mb-2 size-5" />{archived ? '没有归档的图片' : query ? '没有找到匹配的图片' : '媒体库暂无图片'}</div> :
      <div className={cn(styles.grid, 'mt-4')}>
        {assets.map(asset => <article key={asset.id} className={cn(styles.panel, styles.projectCard)}>
          <button type="button" className={styles.cover} aria-label={'预览 ' + asset.name} onClick={() => setPreview(asset)}><AssetImage asset={asset} /></button>
          <div className="px-0.5 pt-2">
            <h2 className="truncate text-sm font-semibold" title={asset.name}>{asset.name}</h2>
            <p className="my-1 text-xs text-muted-foreground">{categoryNames[asset.category] ?? asset.category}{asset.size ? ' · ' + fileSize(asset.size) : ''}{asset.created_at ? ' · ' + formatWorkspaceDate(asset.created_at) : ''}</p>
            <div className="flex flex-wrap items-center gap-1">
              <Button variant="ghost" size="icon" className="size-8" aria-label="复制图片链接" onClick={() => void copy(asset)}><Copy /></Button>
              <Button variant="ghost" size="icon" className="size-8" aria-label="重命名图片" onClick={() => { setRenaming(asset); setName(asset.name); }}><Pencil /></Button>
              <Button variant="ghost" size="icon" className="size-8" aria-label={asset.archived ? '恢复图片' : '归档图片'} disabled={busy}
                onClick={() => void edit(asset, { archived: !asset.archived })}>{asset.archived ? <RotateCcw /> : <Archive />}</Button>
              <Button variant="ghost" size="icon" className="size-8 text-destructive hover:text-destructive" aria-label={"删除图片 " + asset.name} disabled={busy}
                onClick={() => { setDeleteError(''); setDeleting(asset); }}><Trash2 /></Button>
            </div>
          </div>
        </article>)}
      </div>}
    {!loading && cursor !== null && <Button variant="outline" className="mt-4" disabled={more || busy} onClick={() => void loadMore()}>{more ? '加载中…' : '加载更多'}</Button>}
    <Dialog open={Boolean(preview)} onOpenChange={open => { if (!open) setPreview(undefined); }}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader><DialogTitle className="break-words">{preview?.name}</DialogTitle><DialogDescription>图片预览</DialogDescription></DialogHeader>
        {preview && <><div className="relative h-[55vh] min-w-0 rounded border bg-muted"><Image src={resolveUploadedAssetUrl(preview.url)} alt={preview.name} fill unoptimized className="object-contain" sizes="640px" /></div>
          <DialogFooter><Button asChild variant="outline"><a href={resolveUploadedAssetUrl(preview.url)} target="_blank" rel="noreferrer">打开原图 <ArrowUpRight /></a></Button></DialogFooter></>}
      </DialogContent>
    </Dialog>
    <Dialog open={Boolean(renaming)} onOpenChange={open => { if (!open) setRenaming(undefined); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>重命名图片</DialogTitle><DialogDescription>在媒体库里更改图片名称。</DialogDescription></DialogHeader>
        <form onSubmit={event => { event.preventDefault(); if (renaming && name.trim()) void edit(renaming, { name: name.trim() }); }}>
          <Input maxLength={255} value={name} aria-label="图片名称" onChange={event => setName(event.target.value)} />
          {error && <p className="mt-2 text-sm text-destructive" role="alert">{error}</p>}
          <DialogFooter className="mt-4"><Button type="submit" disabled={busy || !name.trim()}>保存名称</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
    <Dialog open={Boolean(deleting)} onOpenChange={open => { if (!open && !busy) setDeleting(undefined); }}>
      <DialogContent role="alertdialog" className="border-red-300 bg-red-50 dark:border-red-900 dark:bg-[#251618]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-red-800 dark:text-red-200"><Trash2 className="size-5" /> 永久删除图片？</DialogTitle>
          <DialogDescription className="text-red-950/80 dark:text-red-200/85">
            「{deleting?.name}」将从对象存储中删除。CDN 上已缓存的副本会在缓存过期后自动失效。删除后无法恢复，引用此图片的作品也可能无法显示这张图。
          </DialogDescription>
        </DialogHeader>
        {deleteError && <p className="text-sm text-red-800 dark:text-red-200" role="alert">{deleteError}</p>}
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={() => setDeleting(undefined)}>取消</Button>
          <Button variant="destructive" disabled={busy} onClick={() => { if (deleting) void remove(deleting); }}>
            {busy ? '正在删除…' : '永久删除'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}
