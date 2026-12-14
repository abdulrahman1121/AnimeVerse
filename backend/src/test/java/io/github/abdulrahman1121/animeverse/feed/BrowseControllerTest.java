package io.github.abdulrahman1121.animeverse.feed;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;

import java.time.Instant;
import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import io.github.abdulrahman1121.animeverse.anime.AnimeFormat;
import io.github.abdulrahman1121.animeverse.web.ApiExceptionHandler;
import io.github.abdulrahman1121.animeverse.web.NotFoundException;

/**
 * URLs, parameters, headers and error shapes of the browse API, with a hand-written fake service
 * (no database, no Spring context). The real ApiExceptionHandler is plugged in, so these tests
 * also prove what a caller sees when something fails.
 */
class BrowseControllerTest {

	private static final AnimeCard CARD = new AnimeCard(7L, "Gelpiyo", "Gel Piyo", "https://img/c.jpg", "TV",
			"Fall 2026", List.of("Comedy"), "Ep 4 / 12", 74, "Oct 4, 2026", null, "RELEASING");

	static class FakeService extends BrowseService {
		BrowseQuery lastQuery;
		List<Long> lastIds;
		RuntimeException toThrow;

		FakeService() {
			super(null, null, null, null);
		}

		private void maybeThrow() {
			if (toThrow != null) {
				throw toThrow;
			}
		}

		@Override public PageResponse<AnimeCard> browse(BrowseQuery query) {
			maybeThrow();
			lastQuery = query;
			return new PageResponse<>(List.of(CARD), query.page(), query.size(), 1, 1);
		}
		@Override public List<AnimeCard> byIds(List<Long> ids) {
			maybeThrow();
			lastIds = ids;
			return List.of(CARD);
		}
		@Override public long randomId() { maybeThrow(); return 99; }
		@Override public AnimeDetail detail(long id) {
			maybeThrow();
			throw new NotFoundException("No anime with id " + id);
		}
		@Override public List<EpisodeEntry> schedule(Instant from, Instant to) {
			maybeThrow();
			return List.of(new EpisodeEntry(CARD, 5, from));
		}
	}

	FakeService service;
	MockMvc mvc;

	@BeforeEach
	void setUp() {
		service = new FakeService();
		mvc = MockMvcBuilders.standaloneSetup(new BrowseController(service))
				.setControllerAdvice(new ApiExceptionHandler()).build();
	}

	@Test
	void browsePassesEveryParameterToTheServiceAndCachesBriefly() throws Exception {
		mvc.perform(get("/api/anime/browse?q=nar&scope=AIRING&genre=Action&format=MOVIE&letter=n&sort=SCORE&page=2&size=12"))
				.andExpect(status().isOk())
				.andExpect(header().string("Cache-Control", containsString("max-age=60")))
				.andExpect(header().string("Cache-Control", containsString("public")))
				.andExpect(jsonPath("$.items[0].titleRomaji").value("Gelpiyo"))
				.andExpect(jsonPath("$.page").value(2))
				.andExpect(jsonPath("$.totalItems").value(1));
		BrowseQuery q = service.lastQuery;
		assertEquals("nar", q.q());
		assertEquals(BrowseScope.AIRING, q.scope());
		assertEquals("Action", q.genre());
		assertEquals(AnimeFormat.MOVIE, q.format());
		assertEquals("N", q.letter());
		assertEquals(BrowseSort.SCORE, q.sort());
		assertEquals(12, q.size());
	}

	@Test
	void browseDefaultsToTheFirstPageOf24() throws Exception {
		mvc.perform(get("/api/anime/browse")).andExpect(status().isOk());
		assertEquals(0, service.lastQuery.page());
		assertEquals(24, service.lastQuery.size());
		assertEquals(BrowseScope.ALL, service.lastQuery.scope());
	}

	@Test
	void badParametersAreA400WithAProblemBodyThatIsNeverCached() throws Exception {
		for (String url : List.of(
				"/api/anime/browse?scope=NOPE",       // not one of the scopes
				"/api/anime/browse?size=0",
				"/api/anime/browse?size=101",
				"/api/anime/browse?page=-1",
				"/api/anime/browse?page=abc",
				"/api/anime/browse?letter=AB",
				"/api/anime/browse?format=HOLOGRAM",
				"/api/anime/abc")) {
			mvc.perform(get(url))
					.andExpect(status().isBadRequest())
					.andExpect(header().string("Cache-Control", "no-store"))
					.andExpect(jsonPath("$.status").value(400))
					.andExpect(jsonPath("$.title").exists());
		}
	}

	@Test
	void anUnknownAnimeIsA404() throws Exception {
		mvc.perform(get("/api/anime/12345"))
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.status").value(404))
				.andExpect(jsonPath("$.detail").value("No anime with id 12345"));
	}

	@Test
	void scheduleNeedsBothDatesAndParsesIsoInstants() throws Exception {
		mvc.perform(get("/api/schedule")).andExpect(status().isBadRequest());
		mvc.perform(get("/api/schedule?from=2026-12-14T00:00:00Z")).andExpect(status().isBadRequest());
		mvc.perform(get("/api/schedule?from=yesterday&to=today")).andExpect(status().isBadRequest());
		mvc.perform(get("/api/schedule?from=2026-12-14T00:00:00Z&to=2026-12-21T00:00:00Z"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$[0].episode").value(5))
				.andExpect(jsonPath("$[0].airingAt").exists())
				.andExpect(jsonPath("$[0].anime.id").value(7));
	}

	@Test
	void byIdsParsesACommaSeparatedListAndRejectsGarbage() throws Exception {
		mvc.perform(get("/api/anime/by-ids?ids=3,1,2"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$[0].id").value(7));
		assertEquals(List.of(3L, 1L, 2L), service.lastIds);
		mvc.perform(get("/api/anime/by-ids")).andExpect(status().isBadRequest());
		mvc.perform(get("/api/anime/by-ids?ids=1,abc")).andExpect(status().isBadRequest());
	}

	@Test
	void surpriseMeIsNeverCached() throws Exception {
		mvc.perform(get("/api/anime/random"))
				.andExpect(status().isOk())
				.andExpect(header().string("Cache-Control", "no-store"))
				.andExpect(jsonPath("$.id").value(99));
	}

	@Test
	void aDatabaseOutageIsA503WithoutInternals() throws Exception {
		service.toThrow = new DataAccessResourceFailureException("connection to db.internal:5432 refused");
		mvc.perform(get("/api/anime/browse"))
				.andExpect(status().isServiceUnavailable())
				.andExpect(header().string("Cache-Control", "no-store"))
				.andExpect(jsonPath("$.status").value(503))
				.andExpect(jsonPath("$.detail", not(containsString("internal"))));
	}

	@Test
	void anUnexpectedBugIsAGeneric500() throws Exception {
		service.toThrow = new IllegalStateException("secret stack detail");
		mvc.perform(get("/api/anime/browse"))
				.andExpect(status().isInternalServerError())
				.andExpect(jsonPath("$.status").value(500))
				.andExpect(jsonPath("$.detail", not(containsString("secret"))));
	}

	@Test
	void anUnknownUrlAndAWrongMethodAreProperProblems() throws Exception {
		mvc.perform(get("/api/nothing-here")).andExpect(status().isNotFound());
		mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/anime/browse"))
				.andExpect(status().isMethodNotAllowed());
	}
}
