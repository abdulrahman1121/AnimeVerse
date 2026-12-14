package io.github.abdulrahman1121.animeverse.feed;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

import org.junit.jupiter.api.Test;

import io.github.abdulrahman1121.animeverse.web.InvalidRequestException;

class BrowseQueryTest {

	private static BrowseQuery query(String q, String letter, int page, int size) {
		return new BrowseQuery(q, null, null, null, letter, null, page, size);
	}

	@Test
	void defaultsAndTidyingAreApplied() {
		BrowseQuery q = new BrowseQuery("  naruto  ", null, "  ", null, " b ", null, 0, 24);
		assertEquals("naruto", q.q());
		assertNull(q.genre());               // blank means "no filter"
		assertEquals("B", q.letter());       // upper-cased
		assertEquals(BrowseScope.ALL, q.scope());
		assertEquals(BrowseSort.POPULARITY, q.sort());
		assertNull(query("   ", null, 0, 10).q());
	}

	@Test
	void pageAndSizeAreBounded() {
		assertThrows(InvalidRequestException.class, () -> query(null, null, -1, 10));
		assertThrows(InvalidRequestException.class, () -> query(null, null, 0, 0));
		assertThrows(InvalidRequestException.class, () -> query(null, null, 0, BrowseQuery.MAX_PAGE_SIZE + 1));
		assertEquals(BrowseQuery.MAX_PAGE_SIZE, query(null, null, 0, BrowseQuery.MAX_PAGE_SIZE).size());
	}

	@Test
	void searchTextAndLetterAreChecked() {
		assertThrows(InvalidRequestException.class, () -> query("x".repeat(101), null, 0, 10));
		assertEquals("#", query(null, "#", 0, 10).letter());
		assertThrows(InvalidRequestException.class, () -> query(null, "AB", 0, 10));
		assertThrows(InvalidRequestException.class, () -> query(null, "1", 0, 10));
		assertThrows(InvalidRequestException.class, () -> query(null, "%", 0, 10));
	}
}
