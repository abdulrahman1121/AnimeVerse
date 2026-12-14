import { Route, Routes } from 'react-router'
import { Layout } from './components/Layout'
import Bookmarks from './pages/Bookmarks'
import Browse from './pages/Browse'
import Detail from './pages/Detail'
import Home from './pages/Home'
import NotFound from './pages/NotFound'
import Schedule from './pages/Schedule'

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Home />} />
        <Route path="/browse" element={<Browse />} />
        <Route path="/anime/:id" element={<Detail />} />
        <Route path="/schedule" element={<Schedule />} />
        <Route path="/bookmarks" element={<Bookmarks />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}
