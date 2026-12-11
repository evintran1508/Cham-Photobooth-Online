import { ArrowLeftRight, Check } from 'lucide-react'
import { useState } from 'react'
import { CaptureSettingsDialog } from '../camera/CaptureSettingsDialog'

export function MobileTurnOrder({ cells, canArrange, arrangeOwner, onSwap, onClose }: {
  cells: { owner: string; mine: boolean; photo?: string }[]
  canArrange: boolean
  arrangeOwner: string
  onSwap: (from: number, to: number) => void
  onClose: () => void
}) {
  const [selected, setSelected] = useState<number | null>(null)
  const [notice, setNotice] = useState('')

  return (
    <CaptureSettingsDialog title={canArrange ? 'Đổi vị trí lượt chụp' : 'Lượt chụp'} closeLabel="Đóng lượt chụp" onClose={onClose}>
      <p className="min-h-10 text-sm text-[#4a433d]" aria-live="polite">
        {canArrange
          ? selected === null ? notice || 'Chạm vào hai ô để đổi vị trí.' : `Đã chọn ô ${selected + 1}. Chạm ô thứ hai để đổi.`
          : `${arrangeOwner} có quyền đổi vị trí. Chủ phòng có thể cấp quyền trong Cài đặt phòng.`}
      </p>
      <div className="grid grid-cols-3 gap-2" role="group" aria-label="Các ô theo thứ tự chụp">
        {cells.map(({ owner, mine, photo }, index) => {
          const picked = selected === index
          return (
            <button
              key={index}
              type="button"
              aria-label={`Ô ${index + 1} · ${owner}`}
              aria-pressed={canArrange ? picked : undefined}
              disabled={!canArrange}
              onClick={() => {
                if (selected === null || picked) {
                  setSelected(picked ? null : index)
                  setNotice('')
                  return
                }
                onSwap(selected, index)
                setNotice(`Đã đổi ô ${selected + 1} và ô ${index + 1}. Chạm hai ô khác để đổi tiếp.`)
                setSelected(null)
              }}
              className={`relative flex min-h-16 flex-col items-center justify-center overflow-hidden rounded-lg border-2 py-1.5 ${
                picked ? 'border-[#9e1a22] bg-[#f7dfe1]' : 'border-black/10 bg-white/90 enabled:hover:border-[#9e1a22]'
              }`}
            >
              {photo && <img src={photo} alt="" className="absolute inset-0 h-full w-full object-cover opacity-20" />}
              <span className="relative text-xs font-bold">Ô {index + 1}</span>
              <span className={`relative text-[11px] font-bold ${mine ? 'text-[#831720]' : 'text-[#604400]'}`}>{owner}</span>
              {picked && <Check aria-hidden="true" className="absolute top-1 right-1 size-3.5 text-[#9e1a22]" />}
            </button>
          )
        })}
      </div>
      {selected !== null && (
        <button type="button" onClick={() => setSelected(null)}
          className="inline-flex items-center gap-1.5 rounded-md px-2 text-xs font-bold text-[#831720] hover:bg-white">
          <ArrowLeftRight aria-hidden="true" className="size-3.5" /> Bỏ chọn ô {selected + 1}
        </button>
      )}
    </CaptureSettingsDialog>
  )
}
