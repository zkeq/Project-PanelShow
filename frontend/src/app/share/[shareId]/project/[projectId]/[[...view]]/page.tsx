import { notFound } from 'next/navigation'
import PortfolioScale from '@/app/project/[username]/PortfolioScale'
import ProjectDetail from '@/app/project/[username]/[projectId]/ProjectDetail'
import ProjectMainDemo from '@/app/project/[username]/[projectId]/demo/ProjectMainDemo'
import ProjectFeatureDemo from '@/app/project/[username]/[projectId]/demo/[demoId]/ProjectFeatureDemo'
import { PortfolioShareNavigation } from '@/hooks/usePortfolioHomePath'
import { portfolioShareMetadata, readPortfolioShare } from '../../../portfolio-share'

export const metadata = portfolioShareMetadata

export default async function SharedProjectPage({ params }: {
  params: Promise<{ shareId: string; projectId: string; view?: string[] }>
}) {
  const { shareId, projectId, view = [] } = await params
  const [section, demoId] = view
  if (view.length > 2 || (section && section !== 'demo')) notFound()

  const { path, data } = await readPortfolioShare(shareId)
  if (!data.projects.some(project => project.id === projectId)) notFound()

  const { username } = data
  const project = section === 'demo'
    ? demoId
      ? <ProjectFeatureDemo username={username} projectId={projectId} demoId={demoId} />
      : <ProjectMainDemo username={username} projectId={projectId} />
    : <ProjectDetail username={username} projectId={projectId} />

  return (
    <PortfolioScale>
      <PortfolioShareNavigation path={path}>
        {project}
      </PortfolioShareNavigation>
    </PortfolioScale>
  )
}
