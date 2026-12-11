import { Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { getAllFilters, registerCustomCubeFilter } from '../../lib/filters'

interface FilterPickerSectionProps {
  activeFilterId: string
  onSelectFilter: (filterId: string) => void
  allowCustomUpload?: boolean
}

export function FilterPickerSection({
  activeFilterId,
  onSelectFilter,
  allowCustomUpload = false,
}: FilterPickerSectionProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [uploadError, setUploadError] = useState('')
  const filters = getAllFilters()
  const cssFilters = filters.filter((f) => !f.lutUrl && !f.lutKey)
  const lutFilters = filters.filter((f) => Boolean(f.lutUrl || f.lutKey))

  const handleCubeFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    try {
      setUploadError('')
      const text = await file.text()
      const created = registerCustomCubeFilter(file.name, text)
      onSelectFilter(created.id)
    } catch {
      setUploadError('Tệp .cube không hợp lệ hoặc chưa đúng chuẩn 3D/1D LUT.')
    }
  }

  return (
    <div className="space-y-3 border-t border-black/10 pt-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-[#171514]">Bộ lọc màu</h2>
          <p className="text-[11px] text-[#4a433d]">
            Màu cơ bản và bộ lọc 3D LUT chuẩn .cube
          </p>
        </div>

        {allowCustomUpload && (
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept=".cube"
              className="hidden"
              onChange={handleCubeFileChange}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[11px] font-bold text-[#171514] ring-1 ring-black/12 transition hover:bg-[#171514] hover:text-white"
            >
              <Upload className="h-3 w-3" /> Nạp file .cube
            </button>
          </>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {cssFilters.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => onSelectFilter(f.id)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              f.id === activeFilterId
                ? 'bg-[#171514] text-white'
                : 'bg-white/75 text-[#171514] ring-1 ring-black/10 hover:bg-white'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {lutFilters.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] font-semibold text-[#4a433d]">
            <span>3D LUT (.cube)</span>
            <span>slaycamera.com (CC BY 4.0)</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {lutFilters.map((f) => {
              const active = f.id === activeFilterId
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onSelectFilter(f.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'bg-[#9e1a22] text-white shadow-xs'
                      : 'bg-white/85 text-[#171514] ring-1 ring-black/12 hover:bg-white'
                  }`}
                >
                  <span>{f.label}</span>
                  {f.badge && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                        active ? 'bg-white/20 text-white' : 'bg-[#171514]/8 text-[#4a433d]'
                      }`}
                    >
                      {f.badge}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {uploadError && <p className="text-xs font-semibold text-[#9e1a22]">{uploadError}</p>}
    </div>
  )
}
