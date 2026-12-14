package io.github.abdulrahman1121.animeverse.feed;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import io.github.abdulrahman1121.animeverse.anime.AnimeFormat;

/**
 * The read API behind the site's pages. Like FeedController it only maps URLs to service calls and
 * parameters to a validated BrowseQuery. Responses that are the same for everyone carry
 * "Cache-Control: public, max-age=60": a CDN or browser may reuse them for a minute, which is
 * plenty because the data only changes every 3 hours. "Surprise me" is never cached.
 */
@RestController
@RequestMapping("/api")
public class BrowseController {

	private static final CacheControl SHORT_CACHE = CacheControl.maxAge(Duration.ofSeconds(60)).cachePublic();

	private final BrowseService service;

	public BrowseController(BrowseService service) {
		this.service = service;
	}

	/** GET /api/anime/browse?q=&scope=&genre=&format=&letter=&sort=&page=&size= */
	@GetMapping("/anime/browse")
	public ResponseEntity<PageResponse<AnimeCard>> browse(
			@RequestParam(required = false) String q,
			@RequestParam(required = false) BrowseScope scope,
			@RequestParam(required = false) String genre,
			@RequestParam(required = false) AnimeFormat format,
			@RequestParam(required = false) String letter,
			@RequestParam(required = false) BrowseSort sort,
			@RequestParam(defaultValue = "0") int page,
			@RequestParam(defaultValue = "24") int size) {
		return cached(service.browse(new BrowseQuery(q, scope, genre, format, letter, sort, page, size)));
	}

	/** GET /api/anime/trending?limit=6 : hero slides */
	@GetMapping("/anime/trending")
	public ResponseEntity<List<AnimeSpotlight>> trending(@RequestParam(defaultValue = "6") int limit) {
		return cached(service.trending(limit));
	}

	/** GET /api/anime/by-ids?ids=3,1,2 (at most 50): the cards for a visitor's bookmarks */
	@GetMapping("/anime/by-ids")
	public ResponseEntity<List<AnimeCard>> byIds(@RequestParam List<Long> ids) {
		return cached(service.byIds(ids));
	}

	/** GET /api/anime/random : {"id": 123}. Never cached, or everyone would get the same "random" show. */
	@GetMapping("/anime/random")
	public ResponseEntity<Map<String, Long>> random() {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(Map.of("id", service.randomId()));
	}

	/** GET /api/anime/{id} */
	@GetMapping("/anime/{id}")
	public ResponseEntity<AnimeDetail> detail(@PathVariable long id) {
		return cached(service.detail(id));
	}

	/** GET /api/genres */
	@GetMapping("/genres")
	public ResponseEntity<List<String>> genres() {
		return cached(service.genres());
	}

	/** GET /api/episodes/latest?limit=24 */
	@GetMapping("/episodes/latest")
	public ResponseEntity<List<EpisodeEntry>> latest(@RequestParam(defaultValue = "24") int limit) {
		return cached(service.latestEpisodes(limit));
	}

	/** GET /api/schedule?from=2026-12-14T00:00:00Z&to=2026-12-21T00:00:00Z (at most 8 days) */
	@GetMapping("/schedule")
	public ResponseEntity<List<EpisodeEntry>> schedule(@RequestParam Instant from, @RequestParam Instant to) {
		return cached(service.schedule(from, to));
	}

	/** GET /api/meta */
	@GetMapping("/meta")
	public ResponseEntity<SiteMeta> meta() {
		return cached(service.meta());
	}

	private static <T> ResponseEntity<T> cached(T body) {
		return ResponseEntity.ok().cacheControl(SHORT_CACHE).body(body);
	}
}
