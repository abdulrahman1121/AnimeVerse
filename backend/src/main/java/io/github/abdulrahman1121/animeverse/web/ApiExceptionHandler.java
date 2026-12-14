package io.github.abdulrahman1121.animeverse.web;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

/**
 * Turns every failure into the same small JSON shape (RFC 9457 "problem details": status, title,
 * detail), so the React app handles errors in one place. Without this, a database outage would
 * leak Spring's default error page.
 *
 * It extends ResponseEntityExceptionHandler, which already maps Spring MVC's own errors (bad
 * parameter type, unknown URL, wrong method...) to the right 4xx. We add our own exceptions, the
 * database being down (503, "try again"), and a catch-all 500 that never shows internals to the
 * caller: the real cause goes to the log. Error responses are marked no-store so a CDN never
 * caches a failure.
 */
@RestControllerAdvice
public class ApiExceptionHandler extends ResponseEntityExceptionHandler {

	private static final Logger log = LoggerFactory.getLogger(ApiExceptionHandler.class);

	@ExceptionHandler(InvalidRequestException.class)
	ResponseEntity<Object> invalid(InvalidRequestException e, WebRequest request) {
		return problem(HttpStatus.BAD_REQUEST, "Invalid request", e.getMessage(), e, request);
	}

	@ExceptionHandler(NotFoundException.class)
	ResponseEntity<Object> notFound(NotFoundException e, WebRequest request) {
		return problem(HttpStatus.NOT_FOUND, "Not found", e.getMessage(), e, request);
	}

	/** Postgres down, a connection pool timeout, a failed query: the caller should retry later. */
	@ExceptionHandler(DataAccessException.class)
	ResponseEntity<Object> database(DataAccessException e, WebRequest request) {
		log.error("Database error while handling a request", e);
		return problem(HttpStatus.SERVICE_UNAVAILABLE, "Temporarily unavailable",
				"The data is temporarily unavailable. Please try again in a moment.", e, request);
	}

	@ExceptionHandler(Exception.class)
	ResponseEntity<Object> unexpected(Exception e, WebRequest request) {
		log.error("Unexpected error while handling a request", e);
		return problem(HttpStatus.INTERNAL_SERVER_ERROR, "Something went wrong",
				"Something went wrong on our side.", e, request);
	}

	/** Also used for the errors the parent class handles, so they get the no-store header too. */
	@Override
	protected ResponseEntity<Object> handleExceptionInternal(Exception ex, Object body, HttpHeaders headers,
			HttpStatusCode statusCode, WebRequest request) {
		HttpHeaders withNoStore = new HttpHeaders();
		withNoStore.putAll(headers);
		withNoStore.setCacheControl("no-store");
		return super.handleExceptionInternal(ex, body, withNoStore, statusCode, request);
	}

	private ResponseEntity<Object> problem(HttpStatus status, String title, String detail, Exception e,
			WebRequest request) {
		ProblemDetail body = ProblemDetail.forStatusAndDetail(status, detail);
		body.setTitle(title);
		return handleExceptionInternal(e, body, new HttpHeaders(), status, request);
	}
}
