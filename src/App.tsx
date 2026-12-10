import { Video } from 'lucide-react'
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
          aria-label="CHẠM Photobooth Online – Trang chủ"
          className="inline-flex shrink-0 flex-col items-center gap-1 rounded-lg px-1"
        >
          <img src="/cham-wordmark.png" alt="" width={282} height={108} className="h-8 w-auto sm:h-9" />
          <img
            src="/cham-photobooth-online.png"
            alt=""
            width={373}
            height={22}
            className="h-auto w-30 sm:w-32"
          />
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
