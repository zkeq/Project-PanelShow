import type { Metadata } from 'next'
import { PortfolioShareNavigation } from '@/hooks/usePortfolioHomePath'
import { getPortfolioSharePath, PORTFOLIO_SHARE_PATH } from '@/lib/site-domain'
import PortfolioScale from '../../project/[username]/PortfolioScale'
import ProjectShowcaseClient from '../../project/[username]/ProjectShowcaseClient'
import SharedTextPage from './SharedTextPage'
import { portfolioShareMetadata, readPortfolioShare } from './portfolio-share'

type SharePageProps = { params: Promise<{ shareId: string }> }

export async function generateMetadata({ params }: SharePageProps): Promise<Metadata> {
  const { shareId } = await params
  return PORTFOLIO_SHARE_PATH.test(getPortfolioSharePath(shareId))
    ? portfolioShareMetadata
    : {}
}

export default async function SharePage({ params }: SharePageProps) {
  const { shareId } = await params
  const path = getPortfolioSharePath(shareId)
  if (!PORTFOLIO_SHARE_PATH.test(path)) return <SharedTextPage shareId={shareId} />

  const share = await readPortfolioShare(shareId)

  return (
    <PortfolioScale>
      <PortfolioShareNavigation path={share.path}>
        <ProjectShowcaseClient key={shareId} username={share.data.username} share={share} />
      </PortfolioShareNavigation>
    </PortfolioScale>
  )
}
