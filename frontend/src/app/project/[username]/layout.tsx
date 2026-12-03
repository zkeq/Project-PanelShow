import type { ReactNode } from 'react'
import PortfolioScale from './PortfolioScale'

export default function PortfolioLayout({ children }: { children: ReactNode }) {
  return <PortfolioScale>{children}</PortfolioScale>
}
