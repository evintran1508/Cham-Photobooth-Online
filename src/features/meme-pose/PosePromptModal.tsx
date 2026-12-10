import { useEffect } from 'react'

interface PosePromptModalProps {
  online?: boolean
  open: boolean
  onAccept: () => void
  onDecline: () => void
}

const PREVIEW_IMAGES = [
  '/memes/pose-01.jpg',
  '/memes/pose-05.jpg',
  '/memes/pose-09.jpg',
  '/memes/pose-24.jpg',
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#320407]/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pose-prompt-title"
    >
      <div className="silver-panel w-full max-w-md rounded-3xl p-6">
        <div className="mb-5 grid grid-cols-4 gap-2">
          {(online ? PREVIEW_IMAGES : [12, 13, 18, 19].map(n => `/memes/pose-${n}.jpg`)).map((src) => (
            <img
              key={src}
              src={src}
              alt=""
              className="aspect-square w-full rounded-xl object-cover ring-1 ring-black/15"
            />
          ))}
        </div>

        <div className="space-y-2 text-center">
          <h2 id="pose-prompt-title" className="text-xl font-bold tracking-tight text-[#171514]">
            Bạn có muốn gợi ý pose không?
          </h2>
          <p className="text-sm leading-relaxed text-[#4a433d]">
            {online
              ? 'Với pose đôi, hai người xem cùng một ảnh mẫu ở lượt chụp của mình.'
              : 'Ảnh mẫu sẽ hiện ngay cạnh phần chụp để bạn dễ nhìn khi tạo dáng.'}
          </p>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onDecline}
            className="rounded-full bg-white/80 py-3 text-sm font-semibold text-[#171514] ring-1 ring-black/12 transition hover:bg-white"
          >
            Không, cảm ơn
          </button>
          <button
            type="button"
            onClick={onAccept}
            className="rounded-full bg-[#9e1a22] py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#171514]"
          >
            Có, bật gợi ý
          </button>
        </div>
      </div>
    </div>
  )
}
