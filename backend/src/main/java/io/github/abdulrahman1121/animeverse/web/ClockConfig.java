package io.github.abdulrahman1121.animeverse.web;

import java.time.Clock;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** One shared clock (UTC). Services take it instead of calling Instant.now(), so tests can fix "now". */
@Configuration
class ClockConfig {

	@Bean
	Clock clock() {
		return Clock.systemUTC();
	}
}
