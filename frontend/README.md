# AnimeVerse frontend

Vite + React 19 + TypeScript. Talks to the Spring Boot API under `/api` on its own origin.

```bash
npm install
npm run dev      # http://localhost:5173, proxies /api to http://localhost:8080
npm test         # Vitest
npm run lint     # oxlint
npm run build    # type-check + production build into dist/
```

Point the dev proxy at another backend with `VITE_BACKEND_URL=https://... npm run dev`.

Layout: `src/api` (HTTP client, types, queries), `src/components`, `src/lib` (pure helpers), `src/test` (test helpers).
