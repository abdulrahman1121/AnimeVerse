import { Route, Routes } from 'react-router'
import { SiteStatus } from './components/SiteStatus'

// Placeholder shell: the real layout and pages arrive in the next branches.
export default function App() {
  return (
    <main style={{ maxWidth: 'var(--maxw)', margin: '0 auto', padding: '2rem 1rem' }}>
      <h1>AnimeVerse</h1>
      <Routes>
        <Route path="/" element={<p>This year in anime.</p>} />
        <Route path="*" element={<p>Page not found.</p>} />
      </Routes>
      <SiteStatus />
    </main>
  )
}
