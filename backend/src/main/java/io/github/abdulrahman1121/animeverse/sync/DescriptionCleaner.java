package io.github.abdulrahman1121.animeverse.sync;

import java.util.regex.Pattern;

/**
 * AniList synopses are HTML-ish ("<br>", "<i>...</i>", "&amp;"). We store plain text with real
 * line breaks, so the site can print it safely: React escapes text, and we never have to
 * trust or render HTML that came from a third party.
 *
 * Pure function: no Spring, no database.
 */
final class DescriptionCleaner {

	private static final Pattern BR = Pattern.compile("(?i)<br\\s*/?>");
	private static final Pattern TAG = Pattern.compile("<[^>]*>");
	private static final Pattern SPACES = Pattern.compile("[ \\t]+");
	private static final Pattern SPACE_AROUND_NEWLINE = Pattern.compile(" ?\\n ?");
	private static final Pattern MANY_NEWLINES = Pattern.compile("\\n{3,}");
	private static final int MAX_LENGTH = 4000; // a sanity cap, far above any real synopsis

	private DescriptionCleaner() {
	}

	/** Returns the cleaned text, or null when nothing readable is left. */
	static String clean(String html) {
		if (html == null) {
			return null;
		}
		String text = BR.matcher(html).replaceAll("\n");
		text = TAG.matcher(text).replaceAll("");
		text = decodeEntities(text);
		text = text.replace("\r", "");
		text = SPACES.matcher(text).replaceAll(" ");
		text = SPACE_AROUND_NEWLINE.matcher(text).replaceAll("\n");
		text = MANY_NEWLINES.matcher(text).replaceAll("\n\n").trim();
		if (text.isEmpty()) {
			return null;
		}
		return text.length() > MAX_LENGTH ? text.substring(0, MAX_LENGTH).trim() + "…" : text;
	}

	/**
	 * Decodes the entities AniList actually uses. "&amp;" goes LAST so "&amp;lt;" becomes the
	 * text "&lt;" and not "<" (decoding twice would turn escaped text back into markup).
	 */
	private static String decodeEntities(String s) {
		return s.replace("&quot;", "\"")
				.replace("&#039;", "'")
				.replace("&#39;", "'")
				.replace("&apos;", "'")
				.replace("&nbsp;", " ")
				.replace("&lt;", "<")
				.replace("&gt;", ">")
				.replace("&amp;", "&");
	}
}
