import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { Inter } from 'next/font/google'
import { AliasProvider, AliasSwitcher } from '@alias-is/next'
import '@/styles/globals.css'

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' })

export const metadata: Metadata = {
  title: 'Polynomial',
  description: 'Issue tracking for teams that ship.',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="font-sans">
        <AliasProvider>
          {children}
          <AliasSwitcher /> {/* renders null (and tree-shakes) unless alias is enabled */}
        </AliasProvider>
      </body>
    </html>
  )
}
