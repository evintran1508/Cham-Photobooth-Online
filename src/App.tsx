import { Images } from 'lucide-react'
import { lazy, Suspense, useEffect, useState } from 'react'
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom'
import { Footer } from './components/Footer'
import { RouteErrorBoundary } from './components/RouteErrorBoundary'
import { countSavedStrips, HISTORY_CHANGED_EVENT } from './lib/savedHistory'
import Home from './pages/Home'
import NotFound from './pages/NotFound'

const Setup = lazy(() => import('./pages/Setup'))
const Upload = lazy(() => import('./pages/Upload'))
const Booth = lazy(() => import('./pages/Booth'))
const LiveBooth = lazy(() => import('./pages/LiveBooth'))
const Editor = lazy(() => import('./pages/Editor'))
const Gallery3D = lazy(() => import('./pages/Gallery3D'))
const Share = lazy(() => import('./pages/Share'))
const Join = lazy(() => import('./pages/Join'))
const DownloadExport = lazy(() => import('./pages/DownloadExport'))

function PageLoadingFallback() {
  return (
    <section className="mx-auto max-w-5xl space-y-4 py-6" aria-label="Đang tải trang">
      <div className="h-9 w-56 animate-pulse rounded-xl bg-white/15" />
      <div className="h-72 animate-pulse rounded-2xl bg-white/15" />
    </section>
  )
}

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

function TopBar() {
  const { pathname } = useLocation()
  const onGallery = pathname.startsWith('/history') || pathname.startsWith('/gallery-3d')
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
    <header className="sticky top-0 z-30 border-b border-[#F1E6D6]/14 bg-[#2B1710] px-3.5 py-2.5 sm:px-6 sm:py-3">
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
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold transition sm:px-3.5 ${
              onGallery
                ? 'bg-[#FFC83D] text-[#3B2218]'
                : 'bg-[#F1E6D6]/12 text-[#F1E6D6] ring-1 ring-[#F1E6D6]/24 hover:bg-[#F1E6D6]/22'
            }`}
          >
            <Images className="h-3.5 w-3.5 shrink-0" />
            <span>Kho ảnh</span>
            {savedCount > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] leading-none font-extrabold tabular-nums ${
                  onGallery ? 'bg-[#3B2218] text-[#FFC83D]' : 'bg-[#FFC83D] text-[#3B2218]'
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
      <ScrollToTop />
      <div className="app-shell flex min-h-screen flex-col">
        <TopBar />

        <main className="mx-auto w-full max-w-5xl flex-1 px-3.5 py-3.5 sm:px-5 md:px-6 md:py-5 lg:py-6">
          <RouteErrorBoundary>
            <Suspense fallback={<PageLoadingFallback />}>
              <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/setup" element={<Setup />} />
                <Route path="/upload" element={<Upload />} />
                <Route path="/booth" element={<Booth />} />
                <Route path="/live/:roomId?" element={<LiveBooth />} />
                <Route path="/edit" element={<Editor />} />
                <Route path="/history" element={<Gallery3D initialView="list" />} />
                <Route path="/gallery-3d" element={<Gallery3D initialView="gallery" />} />
                <Route path="/share/:id" element={<Share />} />
                <Route path="/join/:id" element={<Join />} />
                <Route path="/dl/:id" element={<DownloadExport />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
          </RouteErrorBoundary>
        </main>

        <Footer />
      </div>
    </BrowserRouter>
  )
}
