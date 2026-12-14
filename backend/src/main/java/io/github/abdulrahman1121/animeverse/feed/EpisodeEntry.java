package io.github.abdulrahman1121.animeverse.feed;

import java.time.Instant;

/** One episode airing at one moment, with its show's card. Used by "Latest episodes" and the schedule. */
public record EpisodeEntry(AnimeCard anime, int episode, Instant airingAt) {
}
