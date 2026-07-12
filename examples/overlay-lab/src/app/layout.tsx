import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { AliasProvider, AliasSwitcher } from '@alias-is/next'
import { LabControls } from '@/components/LabControls'
import './globals.css'

export const metadata: Metadata = {
  title: 'alias overlay lab',
  description: 'Isolated iteration environment for the alias switcher overlay.',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AliasProvider>
          {children}
          <LabControls />
          <AliasSwitcher />
        </AliasProvider>
      </body>
    </html>
  )
}
