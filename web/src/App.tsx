import { Navigate, Route, Routes } from 'react-router-dom'
import RequireAuth from './components/RequireAuth'
import Feed from './pages/feed'
import Urca from './pages/urca'
import Clasament from './pages/clasament'
import Studio from './pages/studio'
import Admin from './pages/admin'
import AdsMaker from './pages/admin/AdsMaker'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Feed />} />
      <Route path="/urca" element={<Urca />} />
      <Route path="/clasament" element={<Clasament />} />
      <Route path="/studio" element={<RequireAuth><Studio /></RequireAuth>} />
      <Route path="/admin" element={<RequireAuth><Admin /></RequireAuth>} />
      <Route path="/admin/ads" element={<RequireAuth><AdsMaker /></RequireAuth>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
