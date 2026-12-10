import { FlipHorizontal2, ImagePlus, Shuffle, X } from 'lucide-react'
import type { ChangeEvent } from 'react'
import { cellCount, getLayout } from '../../lib/layouts'
import { useBooth } from '../../store'
import { MEME_PRESETS } from './presets'

interface PosePickerProps {
  activeCell?: number | null
  onClose?: () => void
}

export function PosePicker({ activeCell, onClose }: PosePickerProps) {
  const {
    layoutId,
    memePose,
    updateMemePose,
    setPoseForCell,
    shuffleAllCellPoses,
    addCustomMeme,
  } = useBooth()
  const allMemes = [...MEME_PRESETS, ...memePose.customMemes]
  const totalCells = cellCount(getLayout(layoutId))

  const currentPoseId =
    typeof activeCell === 'number'
      ? memePose.cellPoses[activeCell] ?? memePose.selectedId
      : memePose.selectedId

  const handleUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const url = typeof reader.result === 'string' ? reader.result : ''
      if (!url) return
      addCustomMeme({ id: `custom-${Date.now()}`, url }, activeCell)
    }
    reader.readAsDataURL(file)
    e.target.value = ''
  }

  const pickRandomForAll = () => {
    shuffleAllCellPoses(totalCells)
  }

  const selectPose = (poseId: string) => {
    if (typeof activeCell === 'number') {
      setPoseForCell(activeCell, poseId)
    } else {
      updateMemePose({ enabled: true, selectedId: poseId })
    }
  }

  return (
    <div className="silver-panel space-y-3.5 rounded-2xl p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-[#171514]">
          {typeof activeCell === 'number'
            ? `Chọn ảnh pose cho ô #${activeCell + 1}`
            : 'Chọn ảnh gợi ý pose'}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              updateMemePose({ enabled: false })
              onClose?.()
            }}
            className="rounded-full bg-white/80 px-3 py-1 text-xs font-semibold text-[#171514] ring-1 ring-black/12 transition hover:bg-white"
          >
            Tắt gợi ý
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-full p-1 text-[#4a433d] transition hover:bg-white/70 hover:text-[#171514]"
              aria-label="Đóng kho ảnh"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Image-only grid */}
      <div className="grid max-h-64 grid-cols-3 gap-2 overflow-y-auto pr-1 sm:grid-cols-4">
        {allMemes.map((m) => {
          const active = currentPoseId === m.id
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => selectPose(m.id)}
              className={`overflow-hidden rounded-xl transition duration-150 ${
                active
                  ? 'ring-2 ring-[#9e1a22] ring-offset-1'
                  : 'ring-1 ring-black/15 hover:ring-black/35'
              }`}
            >
              <img src={m.url} alt="" className="aspect-square w-full object-cover" />
            </button>
          )
        })}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={pickRandomForAll}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#171514] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#9e1a22]"
        >
          <Shuffle className="h-3.5 w-3.5" /> Đổi bộ pose mới
        </button>

        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white/80 px-3.5 py-1.5 text-xs font-semibold text-[#171514] ring-1 ring-black/12 transition hover:bg-white">
          <ImagePlus className="h-3.5 w-3.5" /> Thêm ảnh riêng
          <input type="file" accept="image/*" className="hidden" onChange={handleUpload} />
        </label>

        <button
          type="button"
          onClick={() => updateMemePose({ flipped: !memePose.flipped })}
          className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
            memePose.flipped
              ? 'bg-[#171514] text-white'
              : 'bg-white/80 text-[#4a433d] ring-1 ring-black/12 hover:bg-white hover:text-[#171514]'
          }`}
        >
          <FlipHorizontal2 className="h-3.5 w-3.5" /> Lật
        </button>
      </div>
    </div>
  )
}
