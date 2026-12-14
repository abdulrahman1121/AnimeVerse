import { useState } from 'react'

/**
 * A cover image that never leaves a broken-image icon: lazy loaded, and if the image fails to
 * load (or there is none) it shows a plain placeholder with the title's first letter.
 */
export function Poster({ src, title, eager = false }: { src: string | null; title: string; eager?: boolean }) {
  const [failed, setFailed] = useState(false)
  if (!src || failed) {
    return (
      <div className="poster poster-missing" role="img" aria-label={`No cover for ${title}`}>
        <span aria-hidden="true">{title.trim().charAt(0).toUpperCase() || '?'}</span>
      </div>
    )
  }
  return (
    <img
      className="poster"
      src={src}
      alt={title}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      onError={() => setFailed(true)}
    />
  )
}
