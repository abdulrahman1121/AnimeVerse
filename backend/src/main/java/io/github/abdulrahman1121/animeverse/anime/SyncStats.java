package io.github.abdulrahman1121.animeverse.anime;

import java.time.Instant;

/** Freshness of our copy of AniList: the newest sync time (null when nothing is stored yet) and the row count. */
public record SyncStats(Instant lastSyncedAt, long animeCount) {
}
