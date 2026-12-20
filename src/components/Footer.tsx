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
    <footer className="mt-auto border-t border-[#F1E6D6]/14 bg-[#2B1710]/95 px-3.5 py-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-7">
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
            <p className="text-xs leading-relaxed text-[#D8C4AE]">
              Chụp ảnh lấy liền trực tuyến hoặc tải ảnh sẵn có để ghép khung với chế độ Solo,
              Live, Relay và Upload, bộ lọc màu G&apos;MIC cùng kho ảnh lưu trên thiết bị của bạn.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-bold text-[#F1E6D6] sm:pt-1">
            <Link to="/" className="transition hover:text-[#FFC83D]">
              Trang chủ
            </Link>
            <Link to="/upload" className="transition hover:text-[#FFC83D]">
              Ghép ảnh
            </Link>
            <Link to="/history" className="transition hover:text-[#FFC83D]">
              Kho ảnh
            </Link>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#F1E6D6]/12 pt-4 text-[11px] text-[#D8C4AE]/85">
          <span>© {CURRENT_YEAR} CHẠM Photobooth Online</span>
          <div className="flex items-center gap-2.5">
            <span className="font-semibold text-[#F1E6D6]">Design by Evin Tran</span>
            <a
              href="https://www.facebook.com/tran.hung.687701/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Facebook"
              title="Facebook"
              className="grid h-8 w-8 place-items-center rounded-full bg-[#F1E6D6]/12 text-[#F1E6D6] ring-1 ring-[#F1E6D6]/22 transition hover:bg-[#FFC83D] hover:text-[#3B2218]"
            >
              <FacebookIcon />
            </a>
            <a
              href="https://www.instagram.com/_hng.evn/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Instagram"
              title="Instagram"
              className="grid h-8 w-8 place-items-center rounded-full bg-[#F1E6D6]/12 text-[#F1E6D6] ring-1 ring-[#F1E6D6]/22 transition hover:bg-[#FFC83D] hover:text-[#3B2218]"
            >
              <InstagramIcon />
            </a>
          </div>
        </div>
      </div>
    </footer>
  )
}
