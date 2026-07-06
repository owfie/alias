import type { NextRequest } from 'next/server'
import { updateSession } from '@/lib/supabase/middleware'

export async function middleware(request: NextRequest) {
  return updateSession(request)
}

export const config = {
  // Everything except static assets and the alias handler — the handler does
  // its own gating, and a call-sheet link must work in a fresh session
  // (redirecting it to /login would break shareable scenes).
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|api/__alias__|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
}
