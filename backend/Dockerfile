# syntax=docker/dockerfile:1
# Two stages: build the jar with the full JDK, then run it on a smaller JRE-only image.

# ---- Stage 1: build ----
FROM eclipse-temurin:25-jdk AS build
WORKDIR /build
# Copy only what the dependency download needs first, so Docker can cache the (slow) download
# until pom.xml changes.
COPY .mvn .mvn
COPY mvnw pom.xml ./
RUN ./mvnw -q -B dependency:go-offline
COPY src src
# Tests are run in CI against a real Postgres; the image build only packages.
RUN ./mvnw -q -B -DskipTests package && mv target/*.jar app.jar

# ---- Stage 2: run ----
FROM eclipse-temurin:25-jre
# Never run as root inside the container: if the app were compromised, the attacker would
# not own the container.
RUN useradd --system --uid 10001 --no-create-home animeverse
USER animeverse
WORKDIR /app
COPY --from=build /build/app.jar app.jar
EXPOSE 8080
# Use at most 60% of the memory the container is given for the heap, leaving room for the JVM itself.
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=60 -Duser.timezone=UTC"
ENTRYPOINT ["java", "-jar", "app.jar"]
