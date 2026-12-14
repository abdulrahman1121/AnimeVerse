package io.github.abdulrahman1121.animeverse.feed;

import java.time.Instant;

/** Data freshness for the footer. lastSyncedAt is null until the first sync has finished. */
public record SiteMeta(Instant lastSyncedAt, long animeCount) {
}
