package io.github.abdulrahman1121.animeverse.feed;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;

import jakarta.persistence.EntityManager;

import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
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

/**
 * Same idea as FeedQueryCountTest: a page of browse cards must cost a fixed number of SQL
 * statements (count, page, genres, latest episodes) whatever the page size, and the schedule
 * must not do one lookup per episode. Hibernate's statistics count every statement it sends.
 */
@SpringBootTest(properties = "spring.jpa.properties.hibernate.generate_statistics=true")
@Transactional
class BrowseQueryCountTest {

	private static final Instant NOW = Instant.parse("2031-03-10T12:00:00Z");

	@Autowired AnimeRepository animeRepository;
	@Autowired AiringEpisodeRepository episodeRepository;
	@Autowired GenreRepository genreRepository;
	@Autowired EntityManager entityManager;

	BrowseService service;
	Statistics statistics;

	@BeforeEach
	void seed() {
		service = new BrowseService(animeRepository, episodeRepository, genreRepository,
				Clock.fixed(NOW, ZoneOffset.UTC));
		statistics = entityManager.getEntityManagerFactory().unwrap(SessionFactory.class).getStatistics();
		List<Genre> genres = List.of(genreRepository.save(new Genre("Test Qc A")),
				genreRepository.save(new Genre("Test Qc B")), genreRepository.save(new Genre("Test Qc C")));
		for (int i = 0; i < 40; i++) {
			Anime a = animeRepository.save(new Anime(997_000 + i, "Qcount Show " + i, AnimeFormat.TV,
					AnimeStatus.RELEASING, NOW));
			a.setStart(LocalDate.of(2031, 1, 1), DatePrecision.DAY);
			for (Genre g : genres) {
				a.addGenre(g);
			}
			episodeRepository.save(new AiringEpisode(a, (short) 1, NOW.minusSeconds(3600)));
			episodeRepository.save(new AiringEpisode(a, (short) 2, NOW.plusSeconds(3600 + i)));
		}
		entityManager.flush();
		entityManager.clear();
	}

	private long statementsFor(Runnable action) {
		entityManager.clear();
		statistics.clear();
		action.run();
		return statistics.getPrepareStatementCount();
	}

	@Test
	void aPageOfCardsCostsFourStatementsWhateverItsSize() {
		long small = statementsFor(() -> assertEquals(10,
				service.browse(new BrowseQuery("qcount", null, null, null, null, null, 0, 10)).items().size()));
		long large = statementsFor(() -> assertEquals(30,
				service.browse(new BrowseQuery("qcount", null, null, null, null, null, 0, 30)).items().size()));
		assertEquals(4, small);
		assertEquals(4, large);
	}

	@Test
	void theScheduleCostsAFixedNumberOfStatementsToo() {
		long statements = statementsFor(() -> assertEquals(40,
				service.schedule(NOW, NOW.plusSeconds(86400)).size()));
		assertTrue(statements <= 3, "expected at most 3 statements, got " + statements);
	}

	@Test
	void latestEpisodesCostAFixedNumberOfStatements() {
		long statements = statementsFor(() -> assertEquals(30, service.latestEpisodes(30).size()));
		assertTrue(statements <= 3, "expected at most 3 statements, got " + statements);
	}
}
