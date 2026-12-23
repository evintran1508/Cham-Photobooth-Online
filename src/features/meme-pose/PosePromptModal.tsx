import { useEffect } from 'react'

interface PosePromptModalProps {
  online?: boolean
  open: boolean
  onAccept: () => void
  onDecline: () => void
}

const PREVIEW_IMAGES = [
  '/memes/pose-12.jpg',
  '/memes/pose-13.jpg',
  '/memes/pose-01.jpg',
  '/memes/pose-05.jpg',
]

export function PosePromptModal({ open, online, onAccept, onDecline }: PosePromptModalProps) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDecline()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onDecline, open])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#26150E]/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pose-prompt-title"
    >
      <div className="silver-panel w-full max-w-md rounded-3xl p-6">
        <div className="mb-5 grid grid-cols-4 gap-2">
          {PREVIEW_IMAGES.map((src) => (
            <img
              key={src}
              src={src}
              alt=""
              className="aspect-square w-full rounded-xl object-cover ring-1 ring-[#3B2218]/15"
            />
          ))}
        </div>

        <div className="space-y-2 text-center">
          <h2 id="pose-prompt-title" className="text-xl font-bold tracking-tight text-[#2B1810]">
            Bạn có muốn bật gợi ý tạo dáng không?
          </h2>
          <p className="text-sm leading-relaxed text-[#63483B]">
            {online
              ? 'Có đầy đủ cả mẫu tạo dáng một người và hai người, hai người xem cùng ảnh mẫu ở lượt chụp của mình.'
              : 'Có đầy đủ cả mẫu tạo dáng một người và hai người ngay cạnh khung chụp để bạn dễ nhìn khi tạo dáng.'}
          </p>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onDecline}
            className="rounded-full bg-[#FAF5ED] py-3 text-sm font-semibold text-[#2B1810] ring-1 ring-[#3B2218]/12 transition hover:bg-white"
          >
            Không, cảm ơn
          </button>
          <button
            type="button"
            onClick={onAccept}
            className="rounded-full bg-[#FFC83D] py-3 text-sm font-bold text-[#3B2218] shadow-sm transition hover:bg-[#FFB703] hover:shadow-[0_6px_16px_-4px_rgba(245,180,17,0.5)] active:bg-[#E5A300]"
          >
            Có, bật gợi ý
          </button>
        </div>
      </div>
    </div>
  )
}
