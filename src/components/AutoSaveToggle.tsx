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
            variant === 'dark' ? 'text-[#F1E6D6]' : 'text-[#2B1810]'
          }`}
        >
          Lưu vào kho ảnh
        </span>
        <div
          className={`inline-grid grid-cols-2 rounded-full p-1 ${
            variant === 'dark' ? 'bg-black/35 ring-1 ring-[#F1E6D6]/20' : 'bg-[#DFD0BC]'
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
                    ? 'bg-[#FAF5ED] text-[#2B1810] shadow-xs'
                    : variant === 'dark'
                      ? 'text-[#F1E6D6]/80 hover:text-[#F1E6D6]'
                      : 'text-[#4A3327] hover:text-[#2B1810]'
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
        <span className="text-xs font-bold text-[#2B1810]">Lưu vào kho ảnh</span>
        <span className="text-[11px] text-[#63483B]">
          {autoSave ? 'Tự động lưu khi xuất ảnh' : 'Bấm Lưu kho ảnh để lưu'}
        </span>
      </div>
      <div className="grid grid-cols-2 rounded-full bg-[#DFD0BC] p-1">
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
                  ? 'bg-[#FAF5ED] text-[#2B1810] shadow-xs'
                  : 'text-[#4A3327] hover:text-[#2B1810]'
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
