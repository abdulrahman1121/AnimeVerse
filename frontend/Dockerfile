# syntax=docker/dockerfile:1
# Builds the React app, then serves it with Caddy, which also forwards /api/* to the backend.
# One origin for browsers means no CORS configuration (decision 2026-12-14).

# ---- Stage 1: build the static files ----
FROM node:24-slim AS build
WORKDIR /build
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# ---- Stage 2: serve ----
FROM caddy:2
COPY --from=build /build/dist /srv
COPY Caddyfile /etc/caddy/Caddyfile
