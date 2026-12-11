import { Images } from 'lucide-react'
import { useEffect, useState } from 'react'
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom'
import { Footer } from './components/Footer'
import { countSavedStrips, HISTORY_CHANGED_EVENT } from './lib/savedHistory'
import Booth from './pages/Booth'
import Editor from './pages/Editor'
import History from './pages/History'
import Home from './pages/Home'
import Join from './pages/Join'
import LiveBooth from './pages/LiveBooth'
import Setup from './pages/Setup'
import Share from './pages/Share'

function TopBar() {
  const { pathname } = useLocation()
  const onHistory = pathname.startsWith('/history')
  const [savedCount, setSavedCount] = useState(0)

  useEffect(() => {
    let alive = true
    const refreshCount = () => {
      countSavedStrips().then((n) => {
        if (alive) setSavedCount(n)
      })
    }
    refreshCount()
    window.addEventListener(HISTORY_CHANGED_EVENT, refreshCount)
    return () => {
      alive = false
      window.removeEventListener(HISTORY_CHANGED_EVENT, refreshCount)
    }
  }, [pathname])

  return (
    <header className="sticky top-0 z-30 border-b border-white/14 bg-[#53090e] px-3.5 py-2.5 sm:px-6 sm:py-3">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
        <Link
          to="/"
          aria-label="CHẠM Photobooth Online – Trang chủ"
          className="inline-flex shrink-0 flex-col items-center gap-1 rounded-lg px-1"
        >
          <span className="inline-flex items-center gap-1.5">
            <img
              src="/cham-logo-white.png"
              alt=""
              width={489}
              height={564}
              className="h-7 w-auto sm:h-8"
            />
            <img
              src="/cham-wordmark.png"
              alt="CHẠM"
              width={180}
              height={53}
              className="h-5 w-auto sm:h-6"
            />
          </span>
          <img
            src="/cham-photobooth-online.png"
            alt="PHOTOBOOTH ONLINE"
            width={373}
            height={22}
            className="h-auto w-28 sm:w-32"
          />
        </Link>

        <div className="flex items-center gap-2">
          <Link
            to="/history"
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition duration-150 ${
              onHistory
                ? 'bg-white text-[#171514]'
                : 'bg-white/12 text-white ring-1 ring-white/25 hover:bg-white/22'
            }`}
          >
            <Images className="h-3.5 w-3.5" />
            <span>Kho ảnh</span>
            {savedCount > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] leading-none font-extrabold tabular-nums ${
                  onHistory ? 'bg-[#9e1a22] text-white' : 'bg-white text-[#171514]'
                }`}
              >
                {savedCount}
              </span>
            )}
          </Link>
        </div>
      </div>
    </header>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <div className="app-shell flex min-h-screen flex-col">
        <TopBar />

        <main className="mx-auto w-full max-w-5xl flex-1 px-3.5 py-3.5 sm:px-5 md:px-6 md:py-5 lg:py-6">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/setup" element={<Setup />} />
            <Route path="/booth" element={<Booth />} />
            <Route path="/live" element={<LiveBooth />} />
            <Route path="/live/:roomId" element={<LiveBooth />} />
            <Route path="/edit" element={<Editor />} />
            <Route path="/history" element={<History />} />
            <Route path="/share/:id" element={<Share />} />
            <Route path="/join/:id" element={<Join />} />
          </Routes>
        </main>

        <Footer />
      </div>
    </BrowserRouter>
  )
}
