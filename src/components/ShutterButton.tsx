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
      className="grid size-14 shrink-0 place-items-center rounded-full bg-[#9e1a22] text-white shadow-md ring-2 ring-white ring-offset-2 ring-offset-[#9e1a22] transition enabled:hover:bg-[#7d131a] enabled:active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#171514] disabled:opacity-55"
    >
      <Camera aria-hidden="true" className="size-6" />
    </button>
  )
}
