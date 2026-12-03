'use client'

import { useEffect, useState, type ReactNode } from 'react'
import styles from './PortfolioScale.module.css'

export default function PortfolioScale({ children }: { children: ReactNode }) {
  const [compact, setCompact] = useState(false)

  useEffect(() => {
    function updateScreenSize() {
      // Screen width stays stable as the browser's page zoom changes.
      const width = window.screen.width
      setCompact(width >= 1024 && width < 1920)
    }

    updateScreenSize()
    window.addEventListener('resize', updateScreenSize)
    return () => window.removeEventListener('resize', updateScreenSize)
  }, [])

  return <div className={`@container/portfolio ${styles.portfolio}${compact ? ` ${styles.compact}` : ''}`}>{children}</div>
}
