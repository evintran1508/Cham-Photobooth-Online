import { Aperture, Video } from 'lucide-react'
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom'
import Booth from './pages/Booth'
import Editor from './pages/Editor'
import Home from './pages/Home'
import Join from './pages/Join'
import LiveBooth from './pages/LiveBooth'
import Setup from './pages/Setup'
import Share from './pages/Share'

function TopBar() {
  const { pathname } = useLocation()
  const onLive = pathname.startsWith('/live')

  return (
    <header className="sticky top-0 z-30 border-b border-white/14 bg-[#53090e] px-3.5 py-2.5 sm:px-6 sm:py-3">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
        <Link
          to="/"
          className="font-display inline-flex items-center gap-2.5 rounded-lg text-lg font-extrabold tracking-tight text-white no-underline sm:text-xl"
        >
          <span className="grid h-8 w-8 place-items-center rounded-xl bg-gradient-to-b from-[#eeeae5] to-[#cbc4bc] text-[#171514] shadow-sm">
            <Aperture className="h-4.5 w-4.5 text-[#9e1a22]" />
          </span>
          <span>
            SNAP<span className="text-[#f4ccd0]">ORA</span>
          </span>
        </Link>

        {!onLive && (
          <Link
            to="/live"
            className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-b from-[#eeeae5] to-[#d6cfc7] px-4 py-1.5 text-xs font-bold text-[#171514] shadow-sm ring-1 ring-white/40 transition duration-150 hover:brightness-105"
          >
            <Video className="h-3.5 w-3.5 text-[#9e1a22]" />
            Chụp cùng bạn
          </Link>
        )}
      </div>
    </header>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <TopBar />

      <main className="mx-auto max-w-5xl px-3.5 py-3.5 sm:px-6 md:py-8">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/setup" element={<Setup />} />
          <Route path="/booth" element={<Booth />} />
          <Route path="/live" element={<LiveBooth />} />
          <Route path="/live/:roomId" element={<LiveBooth />} />
          <Route path="/edit" element={<Editor />} />
          <Route path="/share/:id" element={<Share />} />
          <Route path="/join/:id" element={<Join />} />
        </Routes>
      </main>
    </BrowserRouter>
  )
}
