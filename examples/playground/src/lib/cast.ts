/**
 * Display names for the fixed-UUID cast (see supabase/seed.sql). Display-only
 * convenience: auth.users emails aren't readable through PostgREST, and a
 * demo app doesn't need a profiles table to label five people.
 */
import { CAST } from '@/lib/seeds'

const NAMES: Record<string, string> = {
  [CAST.crew]: 'Sam Okafor (crew)',
  [CAST.producer]: 'Priya Kapoor (producer)',
  [CAST.owner]: 'Alex Meridian (owner)',
  [CAST.client]: 'Financier LLP',
  [CAST.founder]: 'Rowan Ashe (founder)',
}

export function castName(userId: string | null, selfId?: string): string {
  if (!userId) return '—'
  if (selfId && userId === selfId) return 'you'
  return NAMES[userId] ?? 'Team member'
}
