import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { getSharedPortfolio } from '@/lib/api'
import { getPortfolioSharePath, getPortfolioUsername, PORTFOLIO_SHARE_PATH } from '@/lib/site-domain'
import PortfolioScale from '../../project/[username]/PortfolioScale'
import ProjectShowcaseClient from '../../project/[username]/ProjectShowcaseClient'
import SharedTextPage from './SharedTextPage'

type SharePageProps = { params: Promise<{ shareId: string }> }

export async function generateMetadata({ params }: SharePageProps): Promise<Metadata> {
  const { shareId } = await params
  return PORTFOLIO_SHARE_PATH.test(getPortfolioSharePath(shareId))
    ? { title: '分享作品集', robots: { index: false, follow: false }, referrer: 'no-referrer' }
    : {}
}

export default async function SharePage({ params }: SharePageProps) {
  const { shareId } = await params
  const path = getPortfolioSharePath(shareId)
  if (!PORTFOLIO_SHARE_PATH.test(path)) return <SharedTextPage shareId={shareId} />

  const data = await getSharedPortfolio(shareId)
  if (!data) notFound()

  const host = (await headers()).get('host')?.split(':')[0] ?? ''
  const site = getPortfolioUsername(host)
  if (site && site !== data.username) notFound()

  return (
    <PortfolioScale>
      <ProjectShowcaseClient key={shareId} username={data.username} share={{ path, data }} />
    </PortfolioScale>
  )
}
