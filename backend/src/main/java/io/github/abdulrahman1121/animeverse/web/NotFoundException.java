package io.github.abdulrahman1121.animeverse.web;

/** What the caller asked for doesn't exist (an unknown anime id). Becomes HTTP 404. */
public class NotFoundException extends RuntimeException {

	public NotFoundException(String message) {
		super(message);
	}
}
