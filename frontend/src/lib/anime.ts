import type { AnimeStatus } from '../api/types'

/** Many shows have no English title, so every screen falls back to the romaji title. */
export function displayTitle(anime: { titleEnglish: string | null; titleRomaji: string }): string {
  return anime.titleEnglish ?? anime.titleRomaji
}

export const STATUS_LABEL: Record<AnimeStatus, string> = {
  RELEASING: 'Airing',
  FINISHED: 'Finished',
  NOT_YET_RELEASED: 'Upcoming',
  HIATUS: 'On hiatus',
  CANCELLED: 'Cancelled',
}

/** What the card's "Ep" chip says for an episode that is airing, e.g. "Ep 11". */
export const episodeChip = (episode: number) => `Ep ${episode}`

/** The short version of "Ep 4 / 12" for a chip. Falls back to nothing when there is nothing to say. */
export function progressChip(episodes: string | null, startDate: string | null): string | null {
  return episodes ?? startDate
}
