package io.github.abdulrahman1121.animeverse.feed;

import io.github.abdulrahman1121.animeverse.anime.AnimeFormat;
import io.github.abdulrahman1121.animeverse.web.InvalidRequestException;

/**
 * Everything a browse request can ask for, checked once, here, so the service never sees junk:
 * a negative page, a page size of 10,000 (a cheap way to ask the server for the whole table),
 * a 5,000-character search. Anything wrong throws InvalidRequestException, which becomes HTTP 400.
 *
 * @param q      search text, matched anywhere in either title; null or blank means no search
 * @param genre  exact genre name (as /api/genres returns it); null means any
 * @param letter one letter A-Z, or "#" for titles starting with a digit or symbol; null means any
 */
public record BrowseQuery(String q, BrowseScope scope, String genre, AnimeFormat format, String letter,
		BrowseSort sort, int page, int size) {

	public static final int MAX_PAGE_SIZE = 100;
	public static final int MAX_SEARCH_LENGTH = 100;

	public BrowseQuery {
		q = blankToNull(q);
		genre = blankToNull(genre);
		letter = blankToNull(letter);
		scope = scope == null ? BrowseScope.ALL : scope;
		sort = sort == null ? BrowseSort.POPULARITY : sort;
		if (page < 0) {
			throw new InvalidRequestException("page must be 0 or more");
		}
		if (size < 1 || size > MAX_PAGE_SIZE) {
			throw new InvalidRequestException("size must be between 1 and " + MAX_PAGE_SIZE);
		}
		if (q != null && q.length() > MAX_SEARCH_LENGTH) {
			throw new InvalidRequestException("q must be at most " + MAX_SEARCH_LENGTH + " characters");
		}
		if (letter != null) {
			letter = letter.toUpperCase(java.util.Locale.ROOT);
			if (!letter.matches("[A-Z]|#")) {
				throw new InvalidRequestException("letter must be A-Z or #");
			}
		}
	}

	private static String blankToNull(String s) {
		if (s == null) {
			return null;
		}
		String t = s.trim();
		return t.isEmpty() ? null : t;
	}
}
