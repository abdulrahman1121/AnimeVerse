package io.github.abdulrahman1121.animeverse.sync;

import java.util.List;

/**
 * One show exactly as AniList's GraphQL API returns it. Field names match the JSON keys,
 * so Jackson (the JSON library inside Spring) fills these records in automatically.
 *
 * A record is a compact, immutable data class: Java generates the constructor, the
 * accessors (media.title(), not getTitle()), equals, hashCode and toString.
 */
public record AniListMedia(
		Integer id,
		Title title,
		String format,
		String status,
		String season,          // null for many ONAs
		Integer seasonYear,
		Integer episodes,       // null while the total isn't announced
		Integer averageScore,   // null until enough people rate it
		List<String> genres,
		FuzzyDate startDate,
		FuzzyDate endDate,
		CoverImage coverImage,
		String description,     // AniList sends HTML-ish text ("<br>", "<i>"); DescriptionCleaner makes it plain
		Integer duration,       // minutes per episode
		Integer popularity,
		String bannerImage,
		Studios studios) {

	/**
	 * The shape the sync had before the detail fields existed. Keeps older callers (and tests)
	 * short: the new fields simply start out null.
	 */
	public AniListMedia(Integer id, Title title, String format, String status, String season, Integer seasonYear,
			Integer episodes, Integer averageScore, List<String> genres, FuzzyDate startDate, FuzzyDate endDate,
			CoverImage coverImage) {
		this(id, title, format, status, season, seasonYear, episodes, averageScore, genres, startDate, endDate,
				coverImage, null, null, null, null, null);
	}

	public record Title(String romaji, String english) {
	}

	/** AniList's partial date: any part may be null, e.g. {2027, 4, null} = "April 2027". */
	public record FuzzyDate(Integer year, Integer month, Integer day) {
	}

	public record CoverImage(String large) {
	}

	/** studios(isMain: true) { nodes { ... } }: GraphQL wraps lists in a "nodes" object. */
	public record Studios(List<Studio> nodes) {
	}

	public record Studio(String name, Boolean isAnimationStudio) {
	}
}
