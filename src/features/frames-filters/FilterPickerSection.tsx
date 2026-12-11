import { FILTERS, getFilter } from '../../lib/filters'

interface FilterPickerSectionProps {
  activeFilterId: string
  onSelectFilter: (filterId: string) => void
}

export function FilterPickerSection({
  activeFilterId,
  onSelectFilter,
}: FilterPickerSectionProps) {
  const resolvedId = getFilter(activeFilterId).id

  return (
    <div className="space-y-2.5 border-t border-black/10 pt-5">
      <h2 className="text-sm font-bold text-[#171514]">Bộ lọc màu</h2>
      <div className="flex flex-wrap gap-1.5">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => onSelectFilter(f.id)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              f.id === resolvedId
                ? 'bg-[#171514] text-white'
                : 'bg-white/75 text-[#171514] ring-1 ring-black/10 hover:bg-white'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>
    </div>
  )
}
