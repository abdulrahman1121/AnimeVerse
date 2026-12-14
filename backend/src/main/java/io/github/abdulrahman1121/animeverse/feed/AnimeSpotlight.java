package io.github.abdulrahman1121.animeverse.feed;

/** One slide of the home page hero: the card plus the extra things a big banner shows. */
public record AnimeSpotlight(AnimeCard anime, String bannerImageUrl, String synopsis, String studio) {
}
