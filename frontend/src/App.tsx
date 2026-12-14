import { Route, Routes } from 'react-router'
import { Layout } from './components/Layout'
import ComingSoon from './pages/ComingSoon'
import Home from './pages/Home'
import NotFound from './pages/NotFound'

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Home />} />
        <Route path="/browse" element={<ComingSoon title="Browse" />} />
        <Route path="/anime/:id" element={<ComingSoon title="Anime" />} />
        <Route path="/schedule" element={<ComingSoon title="Schedule" />} />
        <Route path="/bookmarks" element={<ComingSoon title="Bookmarks" />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}
