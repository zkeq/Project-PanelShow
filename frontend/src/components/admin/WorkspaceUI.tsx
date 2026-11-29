import type { ReactNode } from 'react';
import { ArrowUpRight, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import styles from './AdminWorkspace.module.css';
import { AgentGuideButton } from './tour/AgentGuideButton';

export function WorkspaceHeading({ title, description, count, actions }: {
  title: string; description?: string; count?: number; actions?: ReactNode;
}) {
  return <header className={styles.heading}>
    <div className="min-w-0">
      <div className="flex items-center gap-3"><h1>{title}</h1>{count !== undefined && <span className={styles.count}>{count}</span>}</div>
      {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
    </div>
    {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
  </header>;
}

export function AgentWorkspaceCard({ href = '/admin/agent', title = '通过 Agent 接入',
  description = '复制提示词，让 Agent 从项目仓库整理作品并发布。', className }: {
  href?: string; title?: string; description?: string; className?: string;
}) {
  return <section className={cn(styles.agentCard, className)} data-tour="agent-publishing">
    <div className="min-w-0">
      <h2 className="font-semibold">{title}</h2>
      <p className="my-1.5 text-xs text-muted-foreground">{description}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="outline" size="sm" className={styles.agentButton}>
          <Link href={href} prefetch={false}>打开 Agent 工作台 <ArrowUpRight className="size-3.5" /></Link>
        </Button>
        <AgentGuideButton />
      </div>
    </div>
    <span className={styles.agentVisual} aria-hidden="true"><span><Sparkles className="size-5" /></span></span>
  </section>;
}
