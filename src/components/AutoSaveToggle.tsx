import { useBooth } from '../store'

interface AutoSaveToggleProps {
  compact?: boolean
  variant?: 'panel' | 'dark'
  noDivider?: boolean
}

export function AutoSaveToggle({
  compact = false,
  variant = 'panel',
  noDivider = false,
}: AutoSaveToggleProps) {
  const autoSave = useBooth((s) => s.autoSave)
  const setAutoSave = useBooth((s) => s.setAutoSave)

  const options = [
    { value: true, label: 'Tự động lưu' },
    { value: false, label: 'Lưu thủ công' },
  ] as const

  if (compact) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className={`text-xs font-bold ${
            variant === 'dark' ? 'text-white' : 'text-[#171514]'
          }`}
        >
          Lưu vào kho ảnh
        </span>
        <div
          className={`inline-grid grid-cols-2 rounded-full p-1 ${
            variant === 'dark' ? 'bg-black/35 ring-1 ring-white/20' : 'bg-[#c4bdb4]'
          }`}
        >
          {options.map((opt) => {
            const active = autoSave === opt.value
            return (
              <button
                key={String(opt.value)}
                type="button"
                aria-pressed={active}
                onClick={() => setAutoSave(opt.value)}
                className={`rounded-full px-3 py-1 text-[11px] font-bold transition ${
                  active
                    ? 'bg-white text-[#171514] shadow-xs'
                    : variant === 'dark'
                      ? 'text-white/80 hover:text-white'
                      : 'text-[#332e2a] hover:text-[#171514]'
                }`}
              >
                {opt.label}
              </button>
            )
          })}
        </div>
      </div>
    )
  }

  return (
    <div className={noDivider ? 'space-y-2' : 'space-y-2 border-t border-black/10 pt-4'}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-[#171514]">Lưu vào kho ảnh</span>
        <span className="text-[11px] text-[#4a433d]">
          {autoSave ? 'Tự động lưu khi xuất ảnh' : 'Bấm Lưu lại mới lưu'}
        </span>
      </div>
      <div className="grid grid-cols-2 rounded-full bg-[#c4bdb4] p-1">
        {options.map((opt) => {
          const active = autoSave === opt.value
          return (
            <button
              key={String(opt.value)}
              type="button"
              aria-pressed={active}
              onClick={() => setAutoSave(opt.value)}
              className={`rounded-full py-1.5 text-xs font-bold transition ${
                active
                  ? 'bg-white text-[#171514] shadow-xs'
                  : 'text-[#332e2a] hover:text-[#171514]'
              }`}
            >
              {opt.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}
