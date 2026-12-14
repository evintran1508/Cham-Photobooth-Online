import { Camera } from 'lucide-react'

export function ShutterButton({ onClick, disabled }: {
  onClick: () => void
  disabled: boolean
}) {
  return (
    <button
      type="button"
      aria-label="Chụp ảnh"
      title="Chụp ảnh"
      disabled={disabled}
      onClick={onClick}
      className="grid size-14 shrink-0 place-items-center rounded-full bg-[#FFC83D] text-[#3B2218] shadow-md ring-2 ring-[#F1E6D6] ring-offset-2 ring-offset-[#3B2218] transition enabled:hover:bg-[#FFB703] enabled:active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3B2218] disabled:opacity-55"
    >
      <Camera aria-hidden="true" className="size-6" />
    </button>
  )
}
