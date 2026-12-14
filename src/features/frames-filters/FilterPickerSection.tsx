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
    <div className="space-y-2.5 border-t border-[#3B2218]/12 pt-5">
      <h2 className="text-sm font-bold text-[#2B1810]">Bộ lọc màu</h2>
      <div className="flex flex-wrap gap-1.5">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => onSelectFilter(f.id)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              f.id === resolvedId
                ? 'bg-[#3B2218] text-[#F1E6D6]'
                : 'bg-[#FAF5ED] text-[#2B1810] ring-1 ring-[#3B2218]/12 hover:bg-[#FFF4D1]'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>
    </div>
  )
}
