import { Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import RequireAuth from './components/RequireAuth'
import Feed from './pages/feed'
import Urca from './pages/urca'
import Clasament from './pages/clasament'
import Studio from './pages/studio'
import Admin from './pages/admin'

const publicPaths = ['/', '/urca', '/clasament']

export default function App() {
  const { pathname } = useLocation()
  return (
    <>
      <Routes>
        <Route path="/" element={<Feed />} />
        <Route path="/urca" element={<Urca />} />
        <Route path="/clasament" element={<Clasament />} />
        <Route path="/studio" element={<RequireAuth><Studio /></RequireAuth>} />
        <Route path="/admin" element={<RequireAuth><Admin /></RequireAuth>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      {publicPaths.includes(pathname) && (
        <nav className="nav">
          <NavLink to="/" end>Feed</NavLink>
          <NavLink to="/urca">Urcă</NavLink>
          <NavLink to="/clasament">Clasament</NavLink>
        </nav>
      )}
    </>
  )
}
