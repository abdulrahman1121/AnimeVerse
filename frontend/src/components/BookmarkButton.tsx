import { useBookmarks } from '../hooks/useBookmarks'
import { BookmarkIcon } from './Icons'

export function BookmarkButton({ id, title, className = '' }: { id: number; title: string; className?: string }) {
  const { has, toggle } = useBookmarks()
  const saved = has(id)
  return (
    <button
      type="button"
      className={`bookmark-btn ${saved ? 'is-saved' : ''} ${className}`}
      aria-pressed={saved}
      aria-label={saved ? `Remove ${title} from bookmarks` : `Bookmark ${title}`}
      onClick={() => toggle(id)}
    >
      <BookmarkIcon filled={saved} />
    </button>
  )
}
