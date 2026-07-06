import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getOrgContext } from '@/lib/data'
import styles from './projects.module.scss'

export default async function ProjectsPage() {
  const ctx = await getOrgContext()
  if (!ctx) redirect('/login')

  // RLS does the scoping: no .eq('org_id', …) filter on purpose — the rows
  // that come back are the rows Postgres says this identity may see.
  const supabase = await createClient()
  const { data: projects } = await supabase
    .from('projects')
    .select('id, name, status, org:orgs(name)')
    .order('created_at', { ascending: true })

  return (
    <section>
      <header className={styles.head}>
        <h1>Productions</h1>
        <p className={styles.sub}>
          Everything {ctx.org.name} has on the boards. Rows are scoped by row-level security —
          not by the query.
        </p>
      </header>

      {projects && projects.length > 0 ? (
        <ul className={styles.list} data-testid="projects-list">
          {projects.map((p) => (
            <li key={p.id} className={styles.row}>
              <span className={styles.rowName}>{p.name}</span>
              <span className={styles.status} data-status={p.status}>
                {p.status.replace(/-/g, ' ')}
              </span>
              <span className={styles.rowOrg}>{(p.org as { name?: string } | null)?.name}</span>
            </li>
          ))}
        </ul>
      ) : (
        <div className={styles.empty} data-testid="projects-empty">
          <div className={styles.emptySlate} aria-hidden="true" />
          <h2>Nothing on the call board</h2>
          <p>This company hasn&apos;t staged a production yet. First feature starts here.</p>
          <button type="button">Start a production</button>
        </div>
      )}
    </section>
  )
}
