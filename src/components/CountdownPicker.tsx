import { COUNTDOWN_OPTIONS, countdownLabel } from '../lib/countdown.mjs'

export function CountdownPicker({ value, onChange, disabled }: {
  value: number
  onChange: (seconds: number) => void
  disabled?: boolean
}) {
  return (
    <div className="grid grid-cols-4 rounded-full bg-[#DFD0BC] p-1" role="group" aria-label="Đếm ngược mỗi tấm">
      {COUNTDOWN_OPTIONS.map((seconds) => (
        <button
          key={seconds}
          type="button"
          disabled={disabled}
          aria-pressed={value === seconds}
          onClick={() => onChange(seconds)}
          className={`rounded-full px-1 py-1.5 text-xs font-bold tabular-nums transition disabled:opacity-50 ${
            value === seconds
              ? 'bg-[#FAF5ED] text-[#2B1810] shadow-xs'
              : 'text-[#4A3327] hover:text-[#2B1810]'
          }`}
        >
          {countdownLabel(seconds)}
        </button>
      ))}
    </div>
  )
}
