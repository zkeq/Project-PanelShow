import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { getSharedPortfolio } from '@/lib/api'
import { getPortfolioSharePath, getPortfolioUsername, PORTFOLIO_SHARE_PATH } from '@/lib/site-domain'

export const portfolioShareMetadata = {
  title: '分享作品集',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
} as const

export async function readPortfolioShare(shareId: string) {
  const path = getPortfolioSharePath(shareId)
  if (!PORTFOLIO_SHARE_PATH.test(path)) notFound()

  const data = await getSharedPortfolio(shareId)
  if (!data) notFound()

  const host = (await headers()).get('host')?.split(':')[0] ?? ''
  const site = getPortfolioUsername(host)
  if (site && site !== data.username) notFound()

  return { path, data }
}
