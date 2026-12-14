package io.github.abdulrahman1121.animeverse.feed;

/** How to order browse results. Every order ends with the id, so pages never shuffle between requests. */
public enum BrowseSort {
	POPULARITY,  // most tracked first (default)
	SCORE,       // best rated first, unrated last
	NEWEST,      // latest premiere first
	SOONEST,     // earliest premiere first (for Upcoming)
	RECENTLY_ENDED, // latest end date first (for Finished)
	TITLE        // A to Z by the title the card shows
}
