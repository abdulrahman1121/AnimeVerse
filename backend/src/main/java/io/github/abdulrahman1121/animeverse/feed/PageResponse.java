package io.github.abdulrahman1121.animeverse.feed;

import java.util.List;

/** One page of a bigger list, plus what the UI needs to draw a pager. Pages count from 0. */
public record PageResponse<T>(List<T> items, int page, int size, long totalItems, int totalPages) {
}
