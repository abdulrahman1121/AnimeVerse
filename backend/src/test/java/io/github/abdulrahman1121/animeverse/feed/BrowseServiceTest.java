package io.github.abdulrahman1121.animeverse.feed;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.stream.Collectors;

import jakarta.persistence.EntityManager;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import io.github.abdulrahman1121.animeverse.anime.AiringEpisode;
import io.github.abdulrahman1121.animeverse.anime.AiringEpisodeRepository;
import io.github.abdulrahman1121.animeverse.anime.Anime;
import io.github.abdulrahman1121.animeverse.anime.AnimeFormat;
import io.github.abdulrahman1121.animeverse.anime.AnimeRepository;
import io.github.abdulrahman1121.animeverse.anime.AnimeStatus;
import io.github.abdulrahman1121.animeverse.anime.DatePrecision;
import io.github.abdulrahman1121.animeverse.anime.Genre;
import io.github.abdulrahman1121.animeverse.anime.GenreRepository;
import io.github.abdulrahman1121.animeverse.web.InvalidRequestException;
import io.github.abdulrahman1121.animeverse.web.NotFoundException;

/**
 * The browse service against the real Postgres, inside a transaction that is rolled back.
 *
 * The database also holds the real synced shows, so every browse test searches for the made-up
 * word "zzq" (all seeded titles contain it) and only judges its own rows. The clock is fixed in
 * 2031, where no real episodes exist, so the schedule and "latest" tests see only seeded episodes.
 */
@SpringBootTest
@Transactional
class BrowseServiceTest {

	private static final Instant NOW = Instant.parse("2031-03-10T12:00:00Z");

	@Autowired AnimeRepository animeRepository;
	@Autowired AiringEpisodeRepository episodeRepository;
	@Autowired GenreRepository genreRepository;
	@Autowired EntityManager entityManager;

	BrowseService service;
	Anime alpha, beta, gamma, oldFinished, soon, far, hiatus, percent, digits;

	@BeforeEach
	void seed() {
		service = new BrowseService(animeRepository, episodeRepository, genreRepository,
				Clock.fixed(NOW, ZoneOffset.UTC));
		Genre action = genreRepository.save(new Genre("Test Zzq Action"));
		Genre comedy = genreRepository.save(new Genre("Test Zzq Comedy"));

		alpha = show(1, "Zzq Alpha", null, AnimeStatus.RELEASING, AnimeFormat.TV, 500, 80);
		alpha.setStart(LocalDate.of(2031, 1, 5), DatePrecision.DAY);
		alpha.addGenre(action);
		// Displayed title is the English one, so it sorts under "B", not under "Z".
		beta = show(2, "Zzq Beta Romaji", "Beta Zzq Show", AnimeStatus.RELEASING, AnimeFormat.MOVIE, 900, null);
		beta.setStart(LocalDate.of(2031, 2, 1), DatePrecision.DAY);
		beta.addGenre(action);
		beta.addGenre(comedy);
		gamma = show(3, "Zzq Gamma", null, AnimeStatus.FINISHED, AnimeFormat.TV, 100, 90);
		gamma.setEnd(LocalDate.of(2030, 12, 1), DatePrecision.DAY);
		oldFinished = show(4, "Zzq Old", null, AnimeStatus.FINISHED, AnimeFormat.TV, 50, 70);
		oldFinished.setEnd(LocalDate.of(2025, 6, 1), DatePrecision.DAY); // before the site's year: hidden
		soon = show(5, "Zzq Soon", null, AnimeStatus.NOT_YET_RELEASED, AnimeFormat.TV, 10, null);
		soon.setStart(LocalDate.of(2031, 4, 1), DatePrecision.MONTH);
		far = show(6, "Zzq Far", null, AnimeStatus.NOT_YET_RELEASED, AnimeFormat.TV, 10, null);
		far.setStart(LocalDate.of(2032, 1, 1), DatePrecision.MONTH); // beyond the 3-month window: hidden
		hiatus = show(7, "Zzq Hiatus", null, AnimeStatus.HIATUS, AnimeFormat.TV, 10, null); // hidden in V1
		percent = show(8, "100% Zzq_literal", null, AnimeStatus.RELEASING, AnimeFormat.TV, 1, null);
		digits = show(9, "2 Zzq Digits", null, AnimeStatus.RELEASING, AnimeFormat.TV, 1, null);
		flush();
	}

	private Anime show(int n, String romaji, String english, AnimeStatus status, AnimeFormat format,
			Integer popularity, Integer score) {
		Anime a = new Anime(998_000 + n, romaji, format, status, NOW);
		a.setTitleEnglish(english);
		a.setAverageScore(score == null ? null : score.shortValue());
		a.setDetails("Synopsis of " + romaji, null, (short) 24, "Studio Z", popularity);
		return animeRepository.save(a);
	}

	private void flush() {
		entityManager.flush();
		entityManager.clear();
	}

	private BrowseQuery q(String text, BrowseScope scope, BrowseSort sort) {
		return new BrowseQuery(text, scope, null, null, null, sort, 0, 50);
	}

	private List<String> titles(PageResponse<AnimeCard> page) {
		return page.items().stream().map(c -> c.titleEnglish() != null ? c.titleEnglish() : c.titleRomaji()).toList();
	}

	// --- scope ---------------------------------------------------------------------------

	@Test
	void allScopeShowsAiringFinishedThisYearAndUpcomingSoonButHidesTheRest() {
		List<String> all = titles(service.browse(q("zzq", BrowseScope.ALL, BrowseSort.TITLE)));
		assertEquals(List.of("100% Zzq_literal", "2 Zzq Digits", "Beta Zzq Show", "Zzq Alpha", "Zzq Gamma", "Zzq Soon"), all);
		// hidden: Zzq Old (finished before the year), Zzq Far (too far ahead), Zzq Hiatus (not shown in V1)
	}

	@Test
	void eachScopeReturnsOnlyItsOwnGroup() {
		assertEquals(4, service.browse(q("zzq", BrowseScope.AIRING, BrowseSort.TITLE)).totalItems());
		assertEquals(List.of("Zzq Gamma"), titles(service.browse(q("zzq", BrowseScope.FINISHED, BrowseSort.TITLE))));
		assertEquals(List.of("Zzq Soon"), titles(service.browse(q("zzq", BrowseScope.UPCOMING, BrowseSort.TITLE))));
	}

	// --- sorting -------------------------------------------------------------------------

	@Test
	void popularitySortPutsTheMostTrackedFirst() {
		List<String> t = titles(service.browse(q("zzq", BrowseScope.AIRING, BrowseSort.POPULARITY)));
		assertEquals(List.of("Beta Zzq Show", "Zzq Alpha"), t.subList(0, 2));
	}

	@Test
	void scoreSortPutsBestFirstAndUnratedLast() {
		PageResponse<AnimeCard> page = service.browse(q("zzq", BrowseScope.ALL, BrowseSort.SCORE));
		assertEquals("Zzq Gamma", page.items().get(0).titleRomaji()); // 90
		assertEquals("Zzq Alpha", page.items().get(1).titleRomaji()); // 80
		assertNull(page.items().get(2).averageScore());               // everything after is unrated
		assertNull(page.items().get(page.items().size() - 1).averageScore());
	}

	@Test
	void titleSortUsesTheTitleTheCardShows() {
		List<String> t = titles(service.browse(q("zzq", BrowseScope.AIRING, BrowseSort.TITLE)));
		assertEquals(List.of("100% Zzq_literal", "2 Zzq Digits", "Beta Zzq Show", "Zzq Alpha"), t);
	}

	@Test
	void soonestSortOrdersUpcomingByPremiere() {
		soon.setStart(LocalDate.of(2031, 4, 20), DatePrecision.DAY);
		Anime later = show(10, "Zzq Later", null, AnimeStatus.NOT_YET_RELEASED, AnimeFormat.TV, 1, null);
		later.setStart(LocalDate.of(2031, 5, 1), DatePrecision.DAY);
		Anime sooner = show(11, "Zzq Sooner", null, AnimeStatus.NOT_YET_RELEASED, AnimeFormat.TV, 1, null);
		sooner.setStart(LocalDate.of(2031, 3, 20), DatePrecision.DAY);
		flush();
		assertEquals(List.of("Zzq Sooner", "Zzq Soon", "Zzq Later"),
				titles(service.browse(q("zzq", BrowseScope.UPCOMING, BrowseSort.SOONEST))));
	}

	@Test
	void recentlyEndedSortPutsTheLatestFinishedFirst() {
		Anime later = show(14, "Zzq Ended Later", null, AnimeStatus.FINISHED, AnimeFormat.TV, 1, null);
		later.setEnd(LocalDate.of(2031, 2, 1), DatePrecision.DAY);
		Anime mid = show(15, "Zzq Ended Mid", null, AnimeStatus.FINISHED, AnimeFormat.TV, 1, null);
		mid.setEnd(LocalDate.of(2031, 1, 1), DatePrecision.DAY);
		flush();
		assertEquals(List.of("Zzq Ended Later", "Zzq Ended Mid", "Zzq Gamma"),
				titles(service.browse(q("zzq", BrowseScope.FINISHED, BrowseSort.RECENTLY_ENDED))));
	}

	// --- filters -------------------------------------------------------------------------

	@Test
	void genreFilterKeepsOnlyShowsWithThatGenre() {
		BrowseQuery action = new BrowseQuery("zzq", null, "Test Zzq Action", null, null, BrowseSort.TITLE, 0, 50);
		assertEquals(List.of("Beta Zzq Show", "Zzq Alpha"), titles(service.browse(action)));
		BrowseQuery comedy = new BrowseQuery("zzq", null, "Test Zzq Comedy", null, null, BrowseSort.TITLE, 0, 50);
		assertEquals(List.of("Beta Zzq Show"), titles(service.browse(comedy)));
	}

	@Test
	void anUnknownGenreMatchesNothingInsteadOfFailing() {
		PageResponse<AnimeCard> page = service.browse(
				new BrowseQuery("zzq", null, "No Such Genre", null, null, null, 0, 10));
		assertEquals(0, page.totalItems());
		assertTrue(page.items().isEmpty());
	}

	@Test
	void formatAndLetterFiltersWork() {
		BrowseQuery movies = new BrowseQuery("zzq", null, null, AnimeFormat.MOVIE, null, null, 0, 50);
		assertEquals(List.of("Beta Zzq Show"), titles(service.browse(movies)));
		BrowseQuery b = new BrowseQuery("zzq", null, null, null, "b", null, 0, 50);
		assertEquals(List.of("Beta Zzq Show"), titles(service.browse(b))); // found by the English title's first letter
		BrowseQuery symbols = new BrowseQuery("zzq", null, null, null, "#", BrowseSort.TITLE, 0, 50);
		assertEquals(List.of("100% Zzq_literal", "2 Zzq Digits"), titles(service.browse(symbols)));
	}

	// --- search --------------------------------------------------------------------------

	@Test
	void searchMatchesEitherTitleAnywhereIgnoringCase() {
		assertEquals(List.of("Beta Zzq Show"), titles(service.browse(q("BETA ROMAJI", null, null))));
		assertEquals(List.of("Beta Zzq Show"), titles(service.browse(q("beta zzq show", null, null))));
	}

	@Test
	void likeWildcardsInTheSearchTextAreTreatedAsPlainCharacters() {
		// If % or _ were still wildcards, these would match many more shows.
		assertEquals(List.of("100% Zzq_literal"), titles(service.browse(q("100% zzq", null, null))));
		assertEquals(List.of("100% Zzq_literal"), titles(service.browse(q("zzq_", null, null))));
		assertEquals(0, service.browse(q("zzq\\", null, null)).totalItems());
	}

	@Test
	void sqlInjectionAttemptsAreJustText() {
		assertEquals(0, service.browse(q("zzq' OR '1'='1", null, null)).totalItems());
		assertEquals(0, service.browse(q("'; DROP TABLE anime; --", null, null)).totalItems());
		assertTrue(animeRepository.count() > 0); // the table is still there
	}

	// --- paging --------------------------------------------------------------------------

	@Test
	void pagesSplitTheResultsAndReportTheTotals() {
		BrowseQuery first = new BrowseQuery("zzq", null, null, null, null, BrowseSort.TITLE, 0, 4);
		BrowseQuery second = new BrowseQuery("zzq", null, null, null, null, BrowseSort.TITLE, 1, 4);
		BrowseQuery beyond = new BrowseQuery("zzq", null, null, null, null, BrowseSort.TITLE, 5, 4);
		PageResponse<AnimeCard> p1 = service.browse(first);
		PageResponse<AnimeCard> p2 = service.browse(second);
		assertEquals(4, p1.items().size());
		assertEquals(2, p2.items().size());
		assertEquals(6, p1.totalItems());
		assertEquals(2, p1.totalPages());
		assertTrue(titles(p1).stream().noneMatch(titles(p2)::contains)); // no show on two pages
		assertTrue(service.browse(beyond).items().isEmpty());            // past the end: empty, not an error
	}

	@Test
	void cardsCarryGenresEpisodeProgressAndStatus() {
		episodeRepository.save(new AiringEpisode(animeRepository.findByAnilistId(998_002).orElseThrow(), (short) 3,
				NOW.minusSeconds(3600)));
		episodeRepository.save(new AiringEpisode(animeRepository.findByAnilistId(998_002).orElseThrow(), (short) 4,
				NOW.plusSeconds(3600)));
		flush();
		AnimeCard card = service.browse(q("beta zzq", null, null)).items().get(0);
		assertEquals(List.of("Test Zzq Action", "Test Zzq Comedy"), card.genres());
		assertEquals("Ep 3 / ?", card.episodes()); // episode 4 hasn't aired yet
		assertEquals("RELEASING", card.status());
		assertEquals("Movie", card.format());
	}

	// --- by ids ---------------------------------------------------------------------------

	@Test
	void byIdsReturnsCardsInTheOrderAskedSkippingUnknownAndDuplicateIds() {
		long a = animeRepository.findByAnilistId(998_001).orElseThrow().getId();
		long b = animeRepository.findByAnilistId(998_002).orElseThrow().getId();
		long hidden = animeRepository.findByAnilistId(998_007).orElseThrow().getId(); // hiatus: not in lists
		List<AnimeCard> cards = service.byIds(List.of(b, -5L, a, b, hidden));
		assertEquals(List.of("Zzq Beta Romaji", "Zzq Alpha", "Zzq Hiatus"),
				cards.stream().map(AnimeCard::titleRomaji).toList());
		assertEquals(List.of("Test Zzq Action", "Test Zzq Comedy"), cards.get(0).genres());
		assertEquals("HIATUS", cards.get(2).status());
	}

	@Test
	void byIdsWithNothingFoundIsAnEmptyListNotAnError() {
		assertTrue(service.byIds(List.of(-1L, -2L)).isEmpty());
	}

	@Test
	void byIdsRejectsMissingAndTooManyIds() {
		assertThrows(InvalidRequestException.class, () -> service.byIds(null));
		assertThrows(InvalidRequestException.class, () -> service.byIds(List.of()));
		List<Long> tooMany = java.util.stream.LongStream.rangeClosed(1, BrowseService.MAX_BY_IDS + 1).boxed().toList();
		assertThrows(InvalidRequestException.class, () -> service.byIds(tooMany));
	}

	// --- genres / random / meta ----------------------------------------------------------

	@Test
	void genresAreListedAlphabetically() {
		List<String> genres = service.genres();
		assertTrue(genres.indexOf("Test Zzq Action") >= 0);
		assertTrue(genres.indexOf("Test Zzq Action") < genres.indexOf("Test Zzq Comedy"));
		assertEquals(genres.stream().sorted().toList(), genres.stream().sorted(String::compareTo).toList());
	}

	@Test
	void randomPicksAShowThatIsVisibleOnTheSite() {
		for (int i = 0; i < 10; i++) {
			long id = service.randomId();
			Anime a = animeRepository.findById(id).orElseThrow();
			assertTrue(List.of(AnimeStatus.RELEASING, AnimeStatus.FINISHED, AnimeStatus.NOT_YET_RELEASED)
					.contains(a.getStatus()), a.getTitleRomaji());
		}
	}

	@Test
	void metaReportsTheNewestSyncAndTheRowCount() {
		SiteMeta meta = service.meta();
		assertNotNull(meta.lastSyncedAt());
		assertTrue(meta.animeCount() >= 9);
	}

	// --- spotlight -----------------------------------------------------------------------

	@Test
	void trendingStartsWithTheMostPopularAiringShowThatHasASynopsis() {
		Anime hot = show(12, "Zzq Hot", null, AnimeStatus.RELEASING, AnimeFormat.TV, 2_000_000_000, 60);
		hot.setDetails("A long synopsis " + "word ".repeat(100), "https://img/banner.jpg", (short) 24, "Hot Studio", 2_000_000_000);
		Anime noSynopsis = show(13, "Zzq Mute", null, AnimeStatus.RELEASING, AnimeFormat.TV, 2_100_000_000, 60);
		noSynopsis.setDetails(null, null, null, null, 2_100_000_000); // most popular but nothing to show
		flush();
		List<AnimeSpotlight> hero = service.trending(3);
		assertEquals("Zzq Hot", hero.get(0).anime().titleRomaji());
		assertEquals("https://img/banner.jpg", hero.get(0).bannerImageUrl());
		assertEquals("Hot Studio", hero.get(0).studio());
		assertTrue(hero.get(0).synopsis().endsWith("…"));
		assertTrue(hero.get(0).synopsis().length() <= 330);
		assertFalse(hero.stream().anyMatch(s -> s.anime().titleRomaji().equals("Zzq Mute")));
	}

	@Test
	void synopsisPreviewCutsAtAWordBoundary() {
		assertEquals("short", BrowseService.preview("short"));
		assertNull(BrowseService.preview(null));
		String cut = BrowseService.preview("alpha ".repeat(100));
		assertTrue(cut.endsWith("alpha…"), cut);
	}

	// --- detail --------------------------------------------------------------------------

	@Test
	void detailShowsTheNextEpisodeAndTheTimeline() {
		Anime a = animeRepository.findByAnilistId(998_001).orElseThrow();
		episodeRepository.save(new AiringEpisode(a, (short) 1, NOW.minusSeconds(14 * 86400)));
		episodeRepository.save(new AiringEpisode(a, (short) 2, NOW.minusSeconds(7 * 86400)));
		episodeRepository.save(new AiringEpisode(a, (short) 3, NOW.plusSeconds(2 * 86400)));
		a.setEpisodes((short) 12);
		flush();

		AnimeDetail d = service.detail(a.getId());
		assertEquals("Zzq Alpha", d.titleRomaji());
		assertEquals("Airing", d.statusLabel());
		assertEquals("Ep 2 / 12", d.episodes());
		assertEquals("Studio Z", d.studio());
		assertEquals("24 min per ep", d.duration());
		assertEquals("Synopsis of Zzq Alpha", d.synopsis());
		assertEquals("https://anilist.co/anime/998001", d.anilistUrl());
		assertEquals(List.of("Test Zzq Action"), d.genres());
		assertEquals(3, d.timeline().size());
		assertEquals(3, d.nextEpisode().episode());
		assertEquals(NOW.plusSeconds(2 * 86400), d.nextEpisode().airingAt());
		assertEquals(List.of(true, true, false), d.timeline().stream().map(AnimeDetail.EpisodeSlot::aired).toList());
	}

	@Test
	void detailWorksForAShowWithNoEpisodesAndAHiddenStatus() {
		AnimeDetail d = service.detail(animeRepository.findByAnilistId(998_007).orElseThrow().getId());
		assertEquals("On hiatus", d.statusLabel()); // a bookmarked show that went on hiatus must still open
		assertNull(d.nextEpisode());
		assertTrue(d.timeline().isEmpty());
	}

	@Test
	void detailOfAnUnknownIdIsNotFound() {
		assertThrows(NotFoundException.class, () -> service.detail(-1));
	}

	// --- episodes over time --------------------------------------------------------------

	@Test
	void latestEpisodesListsEachShowOnceNewestFirstAndSkipsOldOnesAndFutureOnes() {
		Anime a = animeRepository.findByAnilistId(998_001).orElseThrow();
		Anime b = animeRepository.findByAnilistId(998_002).orElseThrow();
		episodeRepository.save(new AiringEpisode(a, (short) 4, NOW.minusSeconds(3 * 86400)));
		episodeRepository.save(new AiringEpisode(a, (short) 5, NOW.minusSeconds(3600)));         // newest for a
		episodeRepository.save(new AiringEpisode(b, (short) 9, NOW.minusSeconds(2 * 86400)));
		episodeRepository.save(new AiringEpisode(b, (short) 10, NOW.plusSeconds(86400)));         // future: not "latest"
		episodeRepository.save(new AiringEpisode(a, (short) 1, NOW.minusSeconds(30 * 86400)));    // outside the window
		flush();

		List<EpisodeEntry> latest = service.latestEpisodes(10);
		assertEquals(List.of("Zzq Alpha", "Zzq Beta Romaji"), latest.stream().map(e -> e.anime().titleRomaji()).toList());
		assertEquals(List.of(5, 9), latest.stream().map(EpisodeEntry::episode).toList());
		assertEquals(1, service.latestEpisodes(1).size());
	}

	@Test
	void scheduleReturnsEpisodesInTheRangeOldestFirst() {
		Anime a = animeRepository.findByAnilistId(998_001).orElseThrow();
		Anime b = animeRepository.findByAnilistId(998_002).orElseThrow();
		Instant from = NOW;
		episodeRepository.save(new AiringEpisode(b, (short) 2, from.plusSeconds(2 * 86400)));
		episodeRepository.save(new AiringEpisode(a, (short) 1, from.plusSeconds(86400)));
		episodeRepository.save(new AiringEpisode(a, (short) 2, from.plusSeconds(7 * 86400)));  // == to: excluded
		episodeRepository.save(new AiringEpisode(a, (short) 3, from.minusSeconds(1)));          // before from: excluded
		flush();

		List<EpisodeEntry> entries = service.schedule(from, from.plusSeconds(7 * 86400));
		assertEquals(List.of(1, 2), entries.stream().map(EpisodeEntry::episode).toList());
		assertEquals(List.of("Zzq Alpha", "Zzq Beta Romaji"),
				entries.stream().map(e -> e.anime().titleRomaji()).collect(Collectors.toList()));
		assertEquals(List.of("Test Zzq Action"), entries.get(0).anime().genres());
	}

	@Test
	void scheduleRejectsMissingBackwardsAndHugeRanges() {
		assertThrows(InvalidRequestException.class, () -> service.schedule(null, NOW));
		assertThrows(InvalidRequestException.class, () -> service.schedule(NOW, NOW));
		assertThrows(InvalidRequestException.class, () -> service.schedule(NOW, NOW.minusSeconds(1)));
		assertThrows(InvalidRequestException.class, () -> service.schedule(NOW, NOW.plusSeconds(9 * 86400)));
		assertTrue(service.schedule(NOW, NOW.plusSeconds(8 * 86400)).isEmpty()); // exactly 8 days is allowed
	}

	@Test
	void listLimitsAreBounded() {
		assertThrows(InvalidRequestException.class, () -> service.latestEpisodes(0));
		assertThrows(InvalidRequestException.class, () -> service.latestEpisodes(BrowseService.MAX_LIST + 1));
		assertThrows(InvalidRequestException.class, () -> service.trending(0));
	}
}
