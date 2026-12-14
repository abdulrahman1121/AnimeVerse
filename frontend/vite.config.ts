import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// The browser only ever talks to ONE origin (decision 2026-12-14): in development the dev
// server forwards /api to the Spring Boot backend, in production the CDN does the same.
// Same origin means no CORS rules to configure or get wrong.
const backend = process.env.VITE_BACKEND_URL ?? 'http://localhost:8080'

// Tests that format times run in a fixed zone so they give the same answer on every machine.
process.env.TZ = 'UTC'

export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': backend } },
  preview: { proxy: { '/api': backend } },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
  },
})
