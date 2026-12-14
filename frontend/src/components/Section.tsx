import type { ReactNode } from 'react'
import { Link } from 'react-router'
import './sections.css'

/** A titled block with a coloured bar, like the sections of the home page. */
export function Section({
  title,
  tone = 'blue',
  viewAll,
  children,
}: {
  title: string
  tone?: 'blue' | 'purple' | 'orange'
  viewAll?: string
  children: ReactNode
}) {
  const id = `section-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
  return (
    <section className="section" aria-labelledby={id}>
      <header className={`section-bar tone-${tone}`}>
        <h2 id={id}>{title}</h2>
        {viewAll && (
          <Link to={viewAll} className="section-viewall">
            View all
          </Link>
        )}
      </header>
      <div className="section-body">{children}</div>
    </section>
  )
}
