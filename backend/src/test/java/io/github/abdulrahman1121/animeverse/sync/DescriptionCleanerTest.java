package io.github.abdulrahman1121.animeverse.sync;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class DescriptionCleanerTest {

	@Test
	void nullAndBlankBecomeNull() {
		assertNull(DescriptionCleaner.clean(null));
		assertNull(DescriptionCleaner.clean("   "));
		assertNull(DescriptionCleaner.clean("<br><br>"));
	}

	@Test
	void breaksBecomeNewlinesAndTagsDisappear() {
		assertEquals("Line one\n\nLine two", DescriptionCleaner.clean("Line one<br><br>\nLine <i>two</i>"));
		assertEquals("A\nB", DescriptionCleaner.clean("A<br/>B"));
		assertEquals("Bold text", DescriptionCleaner.clean("<b>Bold</b> text"));
	}

	@Test
	void entitiesAreDecodedOnceOnly() {
		assertEquals("Tom & Jerry's \"show\"", DescriptionCleaner.clean("Tom &amp; Jerry&#039;s &quot;show&quot;"));
		// An escaped entity stays text: it must NOT be decoded a second time into a tag.
		assertEquals("&lt;script&gt;", DescriptionCleaner.clean("&amp;lt;script&amp;gt;"));
	}

	@Test
	void scriptTagsNeverSurvive() {
		String cleaned = DescriptionCleaner.clean("Hi<script>alert(1)</script> there");
		assertTrue(!cleaned.contains("<"), cleaned);
	}

	@Test
	void veryLongTextIsCapped() {
		String cleaned = DescriptionCleaner.clean("x".repeat(10_000));
		assertEquals(4001, cleaned.length()); // 4000 characters plus the ellipsis
		assertTrue(cleaned.endsWith("…"));
	}
}
