import {
  SOCIAL_BACKDROP_OPTIONS,
  SOCIAL_FORMAT_OPTIONS,
  type SocialBackdrop,
  type SocialFormat,
} from '../lib/socialExport'

interface SocialExportControlsProps {
  format: SocialFormat
  backdrop: SocialBackdrop
  onChangeFormat: (next: SocialFormat) => void
  onChangeBackdrop: (next: SocialBackdrop) => void
  variant?: 'dark' | 'light'
  align?: 'center' | 'start'
}

export function SocialExportControls({
  format,
  backdrop,
  onChangeFormat,
  onChangeBackdrop,
  variant = 'dark',
  align = 'center',
}: SocialExportControlsProps) {
  const isLight = variant === 'light'
  const alignClass = align === 'start' ? 'items-start' : 'items-center'
  const justifyClass = align === 'start' ? 'justify-start' : 'justify-center'

  return (
    <div className={`flex w-full flex-col gap-2.5 ${alignClass}`}>
      <div
        role="group"
        aria-label="Tỉ lệ ảnh xuất"
        className={`grid w-full grid-cols-3 items-center gap-1 rounded-full p-1 sm:inline-flex sm:w-auto ${
          align === 'center' ? 'max-w-[330px] sm:max-w-none' : 'max-w-full'
        } ${isLight ? 'bg-[#DFD0BC]' : 'bg-black/35 ring-1 ring-white/15'}`}
      >
        {SOCIAL_FORMAT_OPTIONS.map((opt) => {
          const active = format === opt.id
          return (
            <button
              key={opt.id}
              type="button"
              aria-pressed={active}
              onClick={() => onChangeFormat(opt.id)}
              className={`rounded-full px-2 py-1.5 text-center text-[11px] font-bold whitespace-nowrap transition sm:px-3.5 sm:text-xs ${
                isLight
                  ? active
                    ? 'bg-[#FAF5ED] text-[#2B1810] shadow-xs'
                    : 'text-[#4A3327] hover:text-[#2B1810]'
                  : active
                    ? 'bg-[#F1E6D6] text-[#2B1810] shadow-xs'
                    : 'text-white/80 hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          )
        })}
      </div>

      {format !== 'original' && (
        <div role="group" aria-label="Nền ảnh" className={`flex w-full flex-wrap items-center gap-1.5 ${justifyClass}`}>
          {SOCIAL_BACKDROP_OPTIONS.map((bg) => {
            const active = backdrop === bg.id
            const swatchRing =
              bg.id === 'cream'
                ? 'ring-1 ring-[#3B2218]/25'
                : bg.id === 'cocoa'
                  ? isLight
                    ? 'ring-1 ring-[#3B2218]/25'
                    : 'ring-1 ring-white/35'
                  : ''

            return (
              <button
                key={bg.id}
                type="button"
                aria-pressed={active}
                onClick={() => onChangeBackdrop(bg.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap transition sm:py-1 ${
                  isLight
                    ? active
                      ? 'bg-[#3B2218] text-[#F1E6D6]'
                      : 'bg-[#FAF5ED] text-[#63483B] ring-1 ring-[#3B2218]/12 hover:bg-[#FFF4D1] hover:text-[#2B1810]'
                    : active
                      ? 'bg-white/20 text-white ring-1 ring-white/35'
                      : 'text-white/70 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span aria-hidden="true" className={`size-2.5 rounded-full ${bg.swatchClass} ${swatchRing}`} />
                {bg.label}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
