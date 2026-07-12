import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { AliasProvider, AliasSwitcher } from '@alias-is/next'
import '@/styles/globals.scss'

export const metadata: Metadata = {
  title: 'Backlot',
  description: 'Production management for people who ship films.',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AliasProvider>
          {children}
          <AliasSwitcher /> {/* renders null (and tree-shakes) unless alias is enabled */}
        </AliasProvider>
      </body>
    </html>
  )
}
