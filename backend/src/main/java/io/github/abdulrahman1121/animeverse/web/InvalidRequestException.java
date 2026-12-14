package io.github.abdulrahman1121.animeverse.web;

/** The caller sent something we can't use (bad page size, backwards date range...). Becomes HTTP 400. */
public class InvalidRequestException extends RuntimeException {

	public InvalidRequestException(String message) {
		super(message);
	}
}
