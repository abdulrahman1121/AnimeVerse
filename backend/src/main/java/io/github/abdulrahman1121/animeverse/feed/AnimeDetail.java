package io.github.abdulrahman1121.animeverse.feed;

import java.time.Instant;
import java.util.List;

/**
 * Everything the detail page shows. Like AnimeCard it is a contract: display text is prepared here,
 * and internal fields (our sync time, the raw AniList id) stay in the backend. The AniList link is
 * built from the id so people can follow our data back to its source.
 */
public record AnimeDetail(
		Long id,
		String titleRomaji,
		String titleEnglish,
		String coverImageUrl,
		String bannerImageUrl,
		String format,
		String status,        // raw: RELEASING...
		String statusLabel,   // "Airing"
		String season,
		List<String> genres,
		String episodes,
		Integer averageScore,
		String startDate,
		String endDate,
		String studio,
		String duration,
		String synopsis,
		String anilistUrl,
		EpisodeSlot nextEpisode,
		List<EpisodeSlot> timeline) {

	/** One stored episode: its number, when it airs (or aired), and whether that moment has passed. */
	public record EpisodeSlot(int episode, Instant airingAt, boolean aired) {
	}
}
