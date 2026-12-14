import { useEffect } from 'react'

const SITE = 'AnimeVerse'

/** Sets the browser tab title while a page is shown, and restores the default when it leaves. */
export function useDocumentTitle(title: string | null) {
  useEffect(() => {
    const previous = document.title
    document.title = title ? `${title} · ${SITE}` : `${SITE}: this year in anime`
    return () => {
      document.title = previous
    }
  }, [title])
}
