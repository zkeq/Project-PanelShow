"use client";

import { Activity, ChevronDown, CircleUserRound, History, ImageIcon, LayoutGrid, Link2, LogOut, Moon, PanelLeft, Search, Settings2, Sparkles, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { getProfileSection, resolveUploadedAssetUrl } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/useAuthStore';
import { useTourStore } from './tour/useTourStore';
import { settingsSections } from './settings/settings-sections';
import styles from './AdminWorkspace.module.css';

const mainLinks = [
  { label: '作品', href: '/admin', icon: LayoutGrid },
  { label: '动态', href: '/admin/dynamic', icon: Activity },
  { label: '媒体库', href: '/admin/media', icon: ImageIcon },
  { label: '分享作品集', href: '/admin/shares', icon: Link2 },
];

const SearchContext = createContext<{ query: string; setQuery: (query: string) => void }>({ query: '', setQuery: () => {} });

export function useAdminSearch() {
  return useContext(SearchContext);
}

function sectionName(pathname: string) {
  if (pathname.startsWith('/admin/settings')) return '我的设置';
  if (pathname.startsWith('/admin/projects/create')) return '新建作品';
  if (pathname.startsWith('/admin/projects')) return '编辑作品';
  if (pathname.startsWith('/admin/activity')) return '操作记录';
  if (pathname.startsWith('/admin/agent')) return 'Agent 发布';
  return mainLinks.find(item => pathname === item.href || (item.href !== '/admin' && pathname.startsWith(item.href + '/')))?.label ?? '作品';
}

export function AdminWorkspace({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const name = useAuthStore(state => state.user?.bound_username ?? '');
  const logout = useAuthStore(state => state.logout);
  const startTour = useTourStore(state => state.start);
  const preloadTour = useTourStore(state => state.preload);
  const [query, setQuery] = useState('');
  const [avatar, setAvatar] = useState('');
  const search = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    if (name) {
      getProfileSection<{ avatar?: string }>(name, 'profile')
        .then(result => { if (active) setAvatar(resolveUploadedAssetUrl(result.data?.avatar ?? '')); })
        .catch(() => { if (active) setAvatar(''); });
    }
    return () => { active = false; };
  }, [name]);

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        search.current?.focus();
      }
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, []);

  const account = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="账号菜单" className="rounded-full">
          <span className={cn(styles.avatar, 'size-8')}>
            {avatar ? <Image src={avatar} alt="" unoptimized width={32} height={32} className="size-full object-cover" onError={() => setAvatar('')} /> : <CircleUserRound className="size-4" />}
          </span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem asChild><Link href="/admin/settings"><Settings2 /> 我的设置</Link></DropdownMenuItem>
        <DropdownMenuItem asChild><Link href="/admin/activity"><History /> 操作记录</Link></DropdownMenuItem>
        <DropdownMenuItem data-tour-launcher onPointerEnter={preloadTour} onFocus={preloadTour} onSelect={() => startTour()}><Sparkles /> 互动引导</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => { logout(); router.replace('/admin/login'); }}><LogOut /> 退出登录</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <SearchContext.Provider value={{ query, setQuery }}>
      <div className={styles.shell}>
        <aside className={styles.sidebar} aria-label="管理后台导航">
          <Link href="/admin" className={styles.brand} aria-label="Project-PanelShow">
            <Image src="/icon.svg" alt="" width={34} height={34} priority />
            <span>Project-PanelShow</span>
          </Link>
          <Link href="/admin/settings" className={styles.workspaceProfile} aria-label="我的工作空间">
            <span className={styles.avatar}>
              {avatar ? <Image src={avatar} alt="" unoptimized width={32} height={32} className="size-full object-cover" onError={() => setAvatar('')} /> : <span>{name[0]?.toUpperCase()}</span>}
            </span>
            <span className={styles.profileLabel}><strong>{name}</strong><small>个人工作空间</small></span>
            <ChevronDown className={cn(styles.profileLabel, 'ml-auto size-4 shrink-0')} />
          </Link>
          <nav className={styles.navigation} aria-label="工作区">
            {mainLinks.map(({ label, href, icon: Icon }) => {
              const active = pathname === href || (href === '/admin' ? pathname.startsWith('/admin/projects') : pathname.startsWith(href + '/'));
              return <Link key={href} href={href} className={styles.navLink} aria-current={active ? 'page' : undefined} aria-label={label}><Icon /><span>{label}</span></Link>;
            })}
          </nav>
          <nav className={styles.settings} aria-label="设置" data-tour="settings-navigation">
            <p className={styles.navLabel}>我的设置</p>
            <div className={styles.settingLinks} data-tour="settings-profile-navigation">
              {settingsSections.map(({ id, label, icon: Icon }) => {
                const href = id === 'basic-info' ? '/admin/settings' : '/admin/settings/' + id;
                return <Link key={id} href={href} className={styles.navLink} data-tour={'settings-nav-' + id} aria-current={pathname === href ? 'page' : undefined} aria-label={label}><Icon /><span>{label}</span></Link>;
              })}
            </div>
            <Link href="/admin/settings" className={styles.navLink} aria-label="设置"><Settings2 /><span>设置</span></Link>
          </nav>
        </aside>
        <div className={styles.main}>
          <header className={styles.topbar}>
            <div className={styles.crumb}><PanelLeft className="size-4" aria-hidden="true" /><span>工作空间</span><span aria-hidden="true">/</span><strong>{sectionName(pathname)}</strong></div>
            <div className="flex min-w-0 items-center gap-1 sm:gap-3">
              <label className={styles.search}>
                <Search className="size-4 shrink-0" />
                <input ref={search} aria-label="搜索作品" placeholder="搜索作品" value={query} onChange={event => {
                  setQuery(event.target.value);
                  if (pathname !== '/admin' && event.target.value.trim()) router.push('/admin');
                }} />
                <kbd className="hidden shrink-0 text-xs whitespace-nowrap text-muted-foreground md:inline">⌘ K</kbd>
              </label>
              <Button variant="ghost" size="icon" aria-label="切换明暗主题" onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}>
                <Moon className="size-4 dark:hidden" /><Sun className="hidden size-4 dark:block" />
              </Button>
              {account}
            </div>
          </header>
          <main className={styles.content} data-tour-preview-content>{children}</main>
        </div>
      </div>
    </SearchContext.Provider>
  );
}
