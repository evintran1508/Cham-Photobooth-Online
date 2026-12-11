import { Link } from 'react-router-dom'

const CURRENT_YEAR = new Date().getFullYear()

function FacebookIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 fill-current">
      <path d="M13.5 21v-8.1h2.7l.4-3.2h-3.1V7.7c0-.9.3-1.6 1.6-1.6h1.7V3.2c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3v2.3H7.4v3.2h2.7V21h3.4Z" />
    </svg>
  )
}

function InstagramIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4"
    >
      <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
      <path d="M16 11.37a4 4 0 1 1-7.87 1.26 4 4 0 0 1 7.87-1.26Z" />
      <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
    </svg>
  )
}

export function Footer() {
  return (
    <footer className="mt-auto border-t border-white/14 bg-[#53090e]/92 px-3.5 py-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-7">
      <div className="mx-auto max-w-5xl space-y-5">
        <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-start">
          <div className="max-w-md space-y-2.5">
            <Link to="/" className="inline-flex items-center gap-2">
              <img
                src="/cham-logo-white.png"
                alt=""
                width={489}
                height={564}
                className="h-6 w-auto"
              />
              <img
                src="/cham-wordmark.png"
                alt="CHẠM"
                width={180}
                height={53}
                className="h-4.5 w-auto"
              />
            </Link>
            <p className="text-xs leading-relaxed text-[#f4ccd0]">
              Chụp ảnh lấy liền trực tuyến với chế độ Solo, Live và Relay, bộ lọc màu G&apos;MIC
              cùng kho ảnh lưu trực tiếp trên thiết bị của bạn.
            </p>
          </div>

          <div className="space-y-2.5 sm:text-right">
            <div className="text-xs font-bold text-white">
              Tác giả trang web: <span className="text-[#f4ccd0]">Evin Tran</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 sm:justify-end">
              <a
                href="https://www.facebook.com/tran.hung.687701/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3.5 py-1.5 text-xs font-semibold text-white ring-1 ring-white/22 transition hover:bg-white hover:text-[#171514]"
              >
                <FacebookIcon />
                <span>Facebook</span>
              </a>
              <a
                href="https://www.instagram.com/_hng.evn/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3.5 py-1.5 text-xs font-semibold text-white ring-1 ring-white/22 transition hover:bg-white hover:text-[#171514]"
              >
                <InstagramIcon />
                <span>Instagram</span>
              </a>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/12 pt-4 text-[11px] text-[#f4ccd0]/85">
          <span>© {CURRENT_YEAR} CHẠM Photobooth Online · Evin Tran</span>
          <div className="flex items-center gap-4 font-semibold">
            <Link to="/" className="transition hover:text-white">
              Trang chủ
            </Link>
            <Link to="/history" className="transition hover:text-white">
              Kho ảnh
            </Link>
          </div>
        </div>
      </div>
    </footer>
  )
}
