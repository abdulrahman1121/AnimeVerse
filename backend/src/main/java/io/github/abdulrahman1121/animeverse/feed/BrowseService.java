package io.github.abdulrahman1121.animeverse.feed;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ThreadLocalRandom;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import io.github.abdulrahman1121.animeverse.anime.AiringEpisode;
import io.github.abdulrahman1121.animeverse.anime.AiringEpisodeRepository;
import io.github.abdulrahman1121.animeverse.anime.Anime;
import io.github.abdulrahman1121.animeverse.anime.AnimeRepository;
import io.github.abdulrahman1121.animeverse.anime.Genre;
import io.github.abdulrahman1121.animeverse.anime.GenreRepository;
import io.github.abdulrahman1121.animeverse.anime.MaxAiredEpisode;
import io.github.abdulrahman1121.animeverse.anime.SyncStats;
import io.github.abdulrahman1121.animeverse.web.InvalidRequestException;
import io.github.abdulrahman1121.animeverse.web.NotFoundException;

/**
 * Everything the site reads besides the three original feed lists: search and filtering, the hero,
 * one show's detail, the latest episodes, the weekly schedule, "surprise me" and the footer's
 * freshness. All reads, so the whole class is readOnly.
 *
 * Query budget (guarded by BrowseQueryCountTest): a page of cards costs 4 statements however many
 * cards it holds: the total count, the page of shows, their genres, their latest aired episodes.
 */
@Service
@Transactional(readOnly = true)
public class BrowseService {

	static final int MAX_SCHEDULE_DAYS = 8;
	static final int MAX_LIST = 50;
	static final int MAX_BY_IDS = 50;
	private static final Duration LATEST_WINDOW = Duration.ofDays(7);
	private static final int SYNOPSIS_PREVIEW = 320;

	private final AnimeRepository animeRepository;
	private final AiringEpisodeRepository episodeRepository;
	private final GenreRepository genreRepository;
	private final Clock clock;

	public BrowseService(AnimeRepository animeRepository, AiringEpisodeRepository episodeRepository,
			GenreRepository genreRepository, Clock clock) {
		this.animeRepository = animeRepository;
		this.episodeRepository = episodeRepository;
		this.genreRepository = genreRepository;
		this.clock = clock;
	}

	// ---------------------------------------------------------------------------------------
	// Browse / search
	// ---------------------------------------------------------------------------------------

	public PageResponse<AnimeCard> browse(BrowseQuery query) {
		Instant now = clock.instant();
		Genre genre = null;
		if (query.genre() != null) {
			genre = genreRepository.findByName(query.genre()).orElse(null);
			if (genre == null) {
				// An unknown genre simply matches nothing: that is an answer, not an error.
				return new PageResponse<>(List.of(), query.page(), query.size(), 0, 0);
			}
		}
		Page<Anime> page = animeRepository.findAll(AnimeSpecs.of(query, genre, today(now)),
				PageRequest.of(query.page(), query.size()));
		return new PageResponse<>(toCards(page.getContent(), now), query.page(), query.size(),
				page.getTotalElements(), page.getTotalPages());
	}

	/**
	 * Cards for specific shows, in the order asked: how the Bookmarks page loads a visitor's saved
	 * shows with ONE request. An unknown id is skipped (a bookmarked show can disappear from our data),
	 * and a show whose status is hidden from the lists, such as one on hiatus, is still returned so a
	 * bookmark never silently vanishes.
	 */
	public List<AnimeCard> byIds(List<Long> ids) {
		if (ids == null || ids.isEmpty()) {
			throw new InvalidRequestException("ids is required");
		}
		if (ids.size() > MAX_BY_IDS) {
			throw new InvalidRequestException("At most " + MAX_BY_IDS + " ids at a time");
		}
		List<Long> distinct = ids.stream().distinct().toList();
		Map<Long, Anime> found = animeRepository.findAllById(distinct).stream()
				.collect(Collectors.toMap(Anime::getId, Function.identity()));
		List<Anime> ordered = distinct.stream().map(found::get).filter(java.util.Objects::nonNull).toList();
		return toCards(ordered, clock.instant());
	}

	/** Every genre name, A to Z, for the filter dropdown. */
	public List<String> genres() {
		return genreRepository.findAllByOrderByNameAsc().stream().map(Genre::getName).toList();
	}

	/** The id of a random show from the site's three groups ("Surprise me"). */
	public long randomId() {
		Instant now = clock.instant();
		BrowseQuery all = new BrowseQuery(null, BrowseScope.ALL, null, null, null, BrowseSort.POPULARITY, 0, 1);
		var spec = AnimeSpecs.of(all, null, today(now));
		long total = animeRepository.count(spec);
		if (total == 0) {
			throw new NotFoundException("There is nothing to pick from yet.");
		}
		long index = ThreadLocalRandom.current().nextLong(total);
		return animeRepository.findAll(spec, PageRequest.of((int) index, 1)).getContent().get(0).getId();
	}

	// ---------------------------------------------------------------------------------------
	// Hero
	// ---------------------------------------------------------------------------------------

	/** The most popular airing shows that have a synopsis, as hero slides. */
	public List<AnimeSpotlight> trending(int limit) {
		limit = checkLimit(limit);
		Instant now = clock.instant();
		List<Anime> animes = animeRepository.findTrendingAiring(PageRequest.of(0, limit));
		Map<Long, AnimeCard> cards = cardsById(animes, now);
		return animes.stream()
				.map(a -> new AnimeSpotlight(cards.get(a.getId()), a.getBannerImageUrl(),
						preview(a.getDescription()), a.getStudio()))
				.toList();
	}

	/** Cut at a word boundary so the hero never ends mid-word. */
	static String preview(String text) {
		if (text == null || text.length() <= SYNOPSIS_PREVIEW) {
			return text;
		}
		int cut = text.lastIndexOf(' ', SYNOPSIS_PREVIEW);
		return text.substring(0, cut > SYNOPSIS_PREVIEW / 2 ? cut : SYNOPSIS_PREVIEW).trim() + "…";
	}

	// ---------------------------------------------------------------------------------------
	// Detail
	// ---------------------------------------------------------------------------------------

	public AnimeDetail detail(long id) {
		Anime anime = animeRepository.findDetailById(id)
				.orElseThrow(() -> new NotFoundException("No anime with id " + id));
		Instant now = clock.instant();
		List<AiringEpisode> stored = episodeRepository.findByAnimeIdOrderByEpisodeAsc(id);

		List<AnimeDetail.EpisodeSlot> timeline = stored.stream()
				.map(e -> new AnimeDetail.EpisodeSlot(e.getEpisode(), e.getAiringAt(), !e.getAiringAt().isAfter(now)))
				.toList();
		AnimeDetail.EpisodeSlot next = timeline.stream().filter(s -> !s.aired()).findFirst().orElse(null);
		Short airedMax = timeline.stream().filter(AnimeDetail.EpisodeSlot::aired)
				.map(s -> (short) s.episode()).max(Short::compare).orElse(null);

		return new AnimeDetail(
				anime.getId(), anime.getTitleRomaji(), anime.getTitleEnglish(),
				anime.getCoverImageUrl(), anime.getBannerImageUrl(),
				CardLabels.format(anime.getFormat()), anime.getStatus().name(), CardLabels.status(anime.getStatus()),
				CardLabels.season(anime.getSeason(), anime.getSeasonYear()),
				anime.getGenres().stream().map(Genre::getName).sorted().toList(),
				CardLabels.episodes(airedMax, anime.getEpisodes()),
				anime.getAverageScore() == null ? null : anime.getAverageScore().intValue(),
				CardLabels.date(anime.getStartDate(), anime.getStartPrecision()),
				CardLabels.date(anime.getEndDate(), anime.getEndPrecision()),
				anime.getStudio(), CardLabels.duration(anime.getDuration()), anime.getDescription(),
				"https://anilist.co/anime/" + anime.getAnilistId(),
				next, timeline);
	}

	// ---------------------------------------------------------------------------------------
	// Episodes over time
	// ---------------------------------------------------------------------------------------

	/** The newest episode of each show that aired in the last 7 days, most recent first. */
	public List<EpisodeEntry> latestEpisodes(int limit) {
		limit = checkLimit(limit);
		Instant now = clock.instant();
		List<AiringEpisode> aired = new ArrayList<>(
				episodeRepository.findAiringBetween(now.minus(LATEST_WINDOW), now.plusMillis(1)));
		java.util.Collections.reverse(aired); // newest first
		Map<Long, AiringEpisode> newestPerShow = new LinkedHashMap<>();
		for (AiringEpisode e : aired) {
			newestPerShow.putIfAbsent(e.getAnime().getId(), e); // first seen = newest
		}
		return entries(newestPerShow.values().stream().limit(limit).toList(), now);
	}

	/** Every episode airing in [from, to), oldest first. The range is capped so nobody can ask for the whole table. */
	public List<EpisodeEntry> schedule(Instant from, Instant to) {
		if (from == null || to == null) {
			throw new InvalidRequestException("from and to are required");
		}
		if (!from.isBefore(to)) {
			throw new InvalidRequestException("from must be before to");
		}
		if (Duration.between(from, to).compareTo(Duration.ofDays(MAX_SCHEDULE_DAYS)) > 0) {
			throw new InvalidRequestException("The range can be at most " + MAX_SCHEDULE_DAYS + " days");
		}
		return entries(episodeRepository.findAiringBetween(from, to), clock.instant());
	}

	// ---------------------------------------------------------------------------------------
	// Footer
	// ---------------------------------------------------------------------------------------

	public SiteMeta meta() {
		SyncStats stats = animeRepository.syncStats();
		return new SiteMeta(stats.lastSyncedAt(), stats.animeCount());
	}

	// ---------------------------------------------------------------------------------------
	// Shared helpers
	// ---------------------------------------------------------------------------------------

	private static int checkLimit(int limit) {
		if (limit < 1 || limit > MAX_LIST) {
			throw new InvalidRequestException("limit must be between 1 and " + MAX_LIST);
		}
		return limit;
	}

	private static LocalDate today(Instant now) {
		return now.atZone(ZoneOffset.UTC).toLocalDate();
	}

	/** Turns episodes into entries, building each show's card once (genres + latest aired episode in 2 queries). */
	private List<EpisodeEntry> entries(List<AiringEpisode> episodes, Instant now) {
		List<Anime> shows = episodes.stream().map(AiringEpisode::getAnime).distinct().toList();
		Map<Long, AnimeCard> cards = cardsById(shows, now);
		return episodes.stream()
				.map(e -> new EpisodeEntry(cards.get(e.getAnime().getId()), e.getEpisode(), e.getAiringAt()))
				.toList();
	}

	private List<AnimeCard> toCards(List<Anime> animes, Instant now) {
		Map<Long, AnimeCard> byId = cardsById(animes, now);
		return animes.stream().map(a -> byId.get(a.getId())).toList();
	}

	/**
	 * Two queries for any number of shows: their genres (filled into the already-loaded entities)
	 * and their latest aired episode. An empty list costs nothing.
	 */
	private Map<Long, AnimeCard> cardsById(List<Anime> animes, Instant now) {
		if (animes.isEmpty()) {
			return Map.of();
		}
		List<Long> ids = animes.stream().map(Anime::getId).toList();
		animeRepository.fetchWithGenres(ids);
		Map<Long, Short> aired = episodeRepository.findMaxAiredEpisodes(ids, now).stream()
				.collect(Collectors.toMap(MaxAiredEpisode::animeId, MaxAiredEpisode::episode));
		return animes.stream().collect(Collectors.toMap(Anime::getId,
				a -> AnimeCard.from(a, aired.get(a.getId())), (x, y) -> x, LinkedHashMap::new));
	}
}
