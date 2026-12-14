package io.github.abdulrahman1121.animeverse.feed;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.Expression;
import jakarta.persistence.criteria.Nulls;
import jakarta.persistence.criteria.Order;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;

import org.springframework.data.jpa.domain.Specification;

import io.github.abdulrahman1121.animeverse.anime.Anime;
import io.github.abdulrahman1121.animeverse.anime.AnimeStatus;
import io.github.abdulrahman1121.animeverse.anime.Genre;
import io.github.abdulrahman1121.animeverse.sync.AnimeSyncService;

/**
 * Builds the WHERE and ORDER BY of a browse request out of optional parts. A Specification is
 * Spring Data's way to assemble a query piece by piece (the Criteria API) instead of writing one
 * JPQL string per combination of filters. Every value reaches the database as a bound parameter,
 * never glued into SQL text, so a search box can't inject SQL.
 */
final class AnimeSpecs {

	private AnimeSpecs() {
	}

	/**
	 * @param genre the genre entity for query.genre(), or null for "any genre"
	 * @param today the current UTC date, which decides what still counts as "upcoming"
	 */
	static Specification<Anime> of(BrowseQuery query, Genre genre, LocalDate today) {
		return (root, cq, cb) -> {
			List<Predicate> where = new ArrayList<>();
			where.add(scope(query.scope(), root, cb, today));
			if (query.q() != null) {
				String pattern = "%" + escapeLike(query.q().toLowerCase(java.util.Locale.ROOT)) + "%";
				where.add(cb.or(
						cb.like(cb.lower(root.get("titleRomaji")), pattern, '\\'),
						cb.like(cb.lower(root.get("titleEnglish")), pattern, '\\')));
			}
			if (genre != null) {
				where.add(cb.isMember(genre, root.<java.util.Set<Genre>>get("genres")));
			}
			if (query.format() != null) {
				where.add(cb.equal(root.get("format"), query.format()));
			}
			if (query.letter() != null) {
				where.add(letter(query.letter(), root, cb));
			}
			// The count query Spring Data runs for the total must not carry an ORDER BY.
			if (cq.getResultType() != Long.class) {
				cq.orderBy(order(query.sort(), root, cb));
			}
			return cb.and(where.toArray(Predicate[]::new));
		};
	}

	/** The same three groups as the feed endpoints, so the site can never show a show the feed hides. */
	static Predicate scope(BrowseScope scope, Root<Anime> root, CriteriaBuilder cb, LocalDate today) {
		Predicate airing = cb.equal(root.get("status"), AnimeStatus.RELEASING);
		Predicate finished = cb.and(
				cb.equal(root.get("status"), AnimeStatus.FINISHED),
				cb.greaterThanOrEqualTo(root.<LocalDate>get("endDate"), AnimeSyncService.YEAR_START));
		Predicate upcoming = cb.and(
				cb.equal(root.get("status"), AnimeStatus.NOT_YET_RELEASED),
				cb.greaterThanOrEqualTo(root.<LocalDate>get("startDate"), today),
				cb.lessThan(root.<LocalDate>get("startDate"), today.plusMonths(AnimeSyncService.UPCOMING_MONTHS)));
		return switch (scope) {
			case AIRING -> airing;
			case FINISHED -> finished;
			case UPCOMING -> upcoming;
			case ALL -> cb.or(airing, finished, upcoming);
		};
	}

	/** The title a card shows: English when there is one, else romaji. A-Z and letters use this same title. */
	private static Expression<String> displayTitle(Root<Anime> root, CriteriaBuilder cb) {
		return cb.lower(cb.coalesce(root.<String>get("titleEnglish"), root.<String>get("titleRomaji")));
	}

	private static Predicate letter(String letter, Root<Anime> root, CriteriaBuilder cb) {
		Expression<String> first = cb.substring(displayTitle(root, cb), 1, 1);
		if (letter.equals("#")) {
			return cb.or(cb.lessThan(first, "a"), cb.greaterThan(first, "z"));
		}
		return cb.equal(first, letter.toLowerCase(java.util.Locale.ROOT));
	}

	private static List<Order> order(BrowseSort sort, Root<Anime> root, CriteriaBuilder cb) {
		Order primary = switch (sort) {
			case POPULARITY -> cb.desc(root.get("popularity"), Nulls.LAST);
			case SCORE -> cb.desc(root.get("averageScore"), Nulls.LAST);
			case NEWEST -> cb.desc(root.get("startDate"), Nulls.LAST);
			case SOONEST -> cb.asc(root.get("startDate"), Nulls.LAST);
			case RECENTLY_ENDED -> cb.desc(root.get("endDate"), Nulls.LAST);
			case TITLE -> cb.asc(displayTitle(root, cb));
		};
		return List.of(primary, cb.asc(root.get("id")));
	}

	/** In LIKE, % and _ are wildcards. Escape them (and the escape character) so "100%" searches for "100%". */
	static String escapeLike(String s) {
		return s.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
	}
}
