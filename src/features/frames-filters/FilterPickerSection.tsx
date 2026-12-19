import { FILTERS, getFilter, getFilterPreviewCss } from '../../lib/filters'

interface FilterPickerSectionProps {
  activeFilterId: string
  onSelectFilter: (filterId: string) => void
  samplePhoto?: string
  intensity?: number
  onChangeIntensity?: (v: number) => void
}

const SWATCH_GRADIENTS: Record<string, string> = {
  none: 'linear-gradient(135deg, #F6E3D4 0%, #D9A78B 50%, #7C5C4A 100%)',
  bw: 'linear-gradient(135deg, #F5F5F5 0%, #8A8A8A 55%, #1E1E1E 100%)',
  film: 'linear-gradient(135deg, #E3E3E3 0%, #606060 55%, #0F0F0F 100%)',
  'gmic-kodak-portra-400': 'linear-gradient(135deg, #FFE8CF 0%, #E7A97C 50%, #8E6A58 100%)',
  'gmic-fuji-classic-chrome': 'linear-gradient(135deg, #D5E2DE 0%, #7E9F9B 50%, #3E4D4F 100%)',
  'gmic-polaroid-px70': 'linear-gradient(135deg, #F5E6CC 0%, #C8A27A 55%, #5C493A 100%)',
  'gmic-soft-warming': 'linear-gradient(135deg, #FFF0D4 0%, #F0B67F 55%, #9B6442 100%)',
}

export function FilterPickerSection({
  activeFilterId,
  onSelectFilter,
  samplePhoto,
  intensity = 1,
  onChangeIntensity,
}: FilterPickerSectionProps) {
  const resolved = getFilter(activeFilterId)
  const resolvedId = resolved.id
  const clamped = Math.max(0, Math.min(1, intensity))

  return (
    <div className="space-y-3 border-t border-[#3B2218]/12 pt-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-[#2B1810]">Bộ lọc màu</h2>
        <span className="text-[11px] font-semibold text-[#63483B]">{resolved.label}</span>
      </div>

      <div className="flex snap-x snap-mandatory gap-2 overflow-x-auto px-0.5 pb-1.5 touch-pan-x">
        {FILTERS.map((f) => {
          const active = f.id === resolvedId
          const previewCss = getFilterPreviewCss(f, 1)
          return (
            <button
              key={f.id}
              type="button"
              aria-pressed={active}
              onClick={() => onSelectFilter(f.id)}
              className={`flex w-[76px] shrink-0 snap-start flex-col items-center gap-1.5 rounded-xl p-1.5 text-center transition ${
                active
                  ? 'bg-[#FFF8E6] ring-2 ring-[#FFC83D] border border-[#3B2218]'
                  : 'bg-[#FAF5ED]/85 ring-1 ring-[#3B2218]/12 hover:bg-[#FFF4D1]'
              }`}
            >
              <div className="h-12 w-full overflow-hidden rounded-lg bg-[#26150E]">
                {samplePhoto ? (
                  <img
                    src={samplePhoto}
                    alt=""
                    className="h-full w-full object-cover"
                    style={{ filter: previewCss === 'none' ? undefined : previewCss }}
                  />
                ) : (
                  <div
                    className="h-full w-full"
                    style={{
                      background: SWATCH_GRADIENTS[f.id] ?? SWATCH_GRADIENTS.none,
                    }}
                  />
                )}
              </div>
              <span className="line-clamp-2 w-full text-[10px] leading-tight font-bold text-[#2B1810]">
                {f.label}
              </span>
            </button>
          )
        })}
      </div>

      {resolvedId !== 'none' && onChangeIntensity && (
        <div className="space-y-1.5 rounded-xl bg-[#FAF5ED] px-3 py-2.5 ring-1 ring-[#3B2218]/10">
          <div className="flex items-center justify-between text-[11px] font-bold text-[#2B1810]">
            <span>Độ đậm màu lọc</span>
            <span className="tabular-nums text-[#63483B]">{Math.round(clamped * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(clamped * 100)}
            aria-label="Độ đậm màu lọc"
            onChange={(e) => onChangeIntensity(Number(e.target.value) / 100)}
            className="w-full accent-[#3B2218]"
          />
        </div>
      )}
    </div>
  )
}
