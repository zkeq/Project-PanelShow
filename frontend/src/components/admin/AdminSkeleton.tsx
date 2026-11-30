import { cn } from '@/lib/utils';
import styles from './AdminWorkspace.module.css';

export function SkeletonBlock({ className }: { className: string }) {
  return <div aria-hidden="true" className={cn('rounded-md bg-foreground/10 motion-safe:animate-pulse', className)} />;
}

export function AdminCardSkeletons() {
  return Array.from({ length: 4 }, (_, index) => (
    <div key={index} aria-hidden="true" className={cn(styles.panel, styles.projectCard)}>
      <div className={styles.cover}><SkeletonBlock className="size-full" /></div>
      <div className="space-y-2 px-1 py-2">
        <SkeletonBlock className="h-4 w-2/3" />
        <SkeletonBlock className="h-3 w-4/5" />
        <SkeletonBlock className="h-3 w-1/3" />
      </div>
    </div>
  ));
}

export function AdminRowsSkeleton({ label, className }: { label: string; className?: string }) {
  return (
    <div role="status" aria-label={label} className={cn(styles.panel, 'divide-y', className)}>
      {[0, 1, 2].map(row => (
        <div key={row} className="flex items-start gap-3 p-3 sm:p-4">
          <SkeletonBlock className="size-8 shrink-0" />
          <div className="min-w-0 flex-1 space-y-2">
            <SkeletonBlock className="h-4 w-2/3 max-w-60" />
            <SkeletonBlock className="h-3 w-1/3 max-w-28" />
          </div>
          <SkeletonBlock className="h-3 w-16 shrink-0 sm:w-24" />
        </div>
      ))}
    </div>
  );
}

export function AdminFormSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className={cn(styles.panel, 'space-y-6 p-4 sm:p-6')}>
      <SkeletonBlock className="h-5 w-28" />
      <div className="grid gap-4 md:grid-cols-2">
        {[0, 1, 2, 3].map(field => (
          <div key={field} className="space-y-2">
            <SkeletonBlock className="h-3 w-20" />
            <SkeletonBlock className="h-9 w-full" />
          </div>
        ))}
      </div>
      <SkeletonBlock className="h-24 w-full" />
    </div>
  );
}

export function AdminPageSkeleton({ label = '正在加载管理后台页面' }: { label?: string }) {
  return (
    <div className={styles.sectionFrame}>
      <div className="mb-5 space-y-2">
        <SkeletonBlock className="h-8 w-32" />
        <SkeletonBlock className="h-4 w-64 max-w-full" />
      </div>
      <AdminFormSkeleton label={label} />
    </div>
  );
}

export function AdminWorkspaceSkeleton() {
  return (
    <div className={styles.shell} role="status" aria-label="正在确认登录状态">
      <div className={styles.sidebar}>
        <div className={cn(styles.brand, 'h-[34px]')}>
          <SkeletonBlock className="size-[34px] shrink-0" />
          <div className={styles.profileLabel}><SkeletonBlock className="h-4 w-28" /></div>
        </div>
        <div className={styles.workspaceProfile}>
          <SkeletonBlock className="size-[31px] shrink-0 rounded-full" />
          <div className={cn(styles.profileLabel, 'space-y-1.5')}>
            <SkeletonBlock className="h-3 w-16" />
            <SkeletonBlock className="h-2.5 w-20" />
          </div>
        </div>
        <div className={styles.navigation}>
          {[0, 1, 2].map(link => (
            <div key={link} className={styles.navLink}>
              <SkeletonBlock className="size-4 shrink-0" />
              <div className={styles.profileLabel}><SkeletonBlock className="h-3 w-14" /></div>
            </div>
          ))}
        </div>
      </div>
      <div className={styles.main}>
        <div className={styles.topbar}>
          <SkeletonBlock className="h-4 w-20 sm:w-32" />
          <div className="flex items-center gap-2">
            <SkeletonBlock className="h-8 w-24 sm:w-40" />
            <SkeletonBlock className="size-8 rounded-full" />
          </div>
        </div>
        <div className={styles.content}>
          <div className="mb-5 flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-2">
              <SkeletonBlock className="h-8 w-24" />
              <SkeletonBlock className="h-4 w-48 max-w-full" />
            </div>
            <SkeletonBlock className="h-9 w-24 shrink-0" />
          </div>
          <div className={styles.dashboardPromos}>
            <div className={cn(styles.panel, 'space-y-3 p-4')}>
              <SkeletonBlock className="h-5 w-32" />
              <SkeletonBlock className="h-4 w-2/3" />
              <SkeletonBlock className="h-3 w-1/3" />
            </div>
            <div className={cn(styles.panel, 'space-y-3 p-4')}>
              <SkeletonBlock className="h-5 w-28" />
              <SkeletonBlock className="h-4 w-2/3" />
              <SkeletonBlock className="h-3 w-1/3" />
            </div>
          </div>
          <div className="mb-4 flex gap-3 border-b py-3">
            <SkeletonBlock className="h-4 w-16" />
            <SkeletonBlock className="h-4 w-16" />
            <SkeletonBlock className="h-4 w-16" />
          </div>
          <div className={styles.grid}><AdminCardSkeletons /></div>
        </div>
      </div>
    </div>
  );
}
