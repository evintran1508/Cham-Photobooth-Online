import { PenTool, Trash2, Undo2 } from 'lucide-react'
import type { DoodleStroke } from '../../lib/doodle'

interface DoodleSectionProps {
  frameFgColor: string
  drawingMode: boolean
  onToggleDrawingMode: (enabled: boolean) => void
  brushColor: string
  onChangeBrushColor: (color: string) => void
  brushWidth: number
  onChangeBrushWidth: (w: number) => void
  strokesCount: number
  onUndoStroke: () => void
  onClearStrokes: () => void
}

export type { DoodleStroke }

export function DoodleSection({
  frameFgColor,
  drawingMode,
  onToggleDrawingMode,
  brushColor,
  onChangeBrushColor,
  brushWidth,
  onChangeBrushWidth,
  strokesCount,
  onUndoStroke,
  onClearStrokes,
}: DoodleSectionProps) {
  const colorSwatches = Array.from(
    new Set([frameFgColor, '#FFFFFF', '#FFC83D', '#FF85B3', '#171514', '#E63946']),
  )

  return (
    <div className="space-y-3 border-t border-[#3B2218]/12 pt-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-[#2B1810]">Ký tay</h2>
        <button
          type="button"
          aria-pressed={drawingMode}
          onClick={() => onToggleDrawingMode(!drawingMode)}
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold transition ${
            drawingMode
              ? 'bg-[#3B2218] text-[#FFC83D]'
              : 'bg-[#FAF5ED] text-[#2B1810] ring-1 ring-[#3B2218]/12 hover:bg-[#FFF4D1]'
          }`}
        >
          <PenTool className="size-3.5" />
          {drawingMode ? 'Tắt bút vẽ' : 'Bật bút vẽ'}
        </button>
      </div>

      {(drawingMode || strokesCount > 0) && (
        <div className="space-y-2.5 rounded-xl bg-[#FAF5ED] p-3 ring-1 ring-[#3B2218]/12">
          {drawingMode && (
            <>
              <p className="text-[11px] font-medium text-[#63483B]">
                Chạm kéo trực tiếp lên dải ảnh để ký tay.
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {colorSwatches.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`Màu bút ${hex}`}
                      onClick={() => onChangeBrushColor(hex)}
                      className={`size-6 rounded-full ring-2 transition ${
                        brushColor === hex ? 'scale-110 ring-[#3B2218]' : 'ring-black/15'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  {[
                    { label: 'Mảnh', value: 4 },
                    { label: 'Vừa', value: 8 },
                  ].map((w) => (
                    <button
                      key={w.value}
                      type="button"
                      aria-pressed={brushWidth === w.value}
                      onClick={() => onChangeBrushWidth(w.value)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                        brushWidth === w.value
                          ? 'bg-[#3B2218] text-[#F1E6D6]'
                          : 'bg-white text-[#2B1810] ring-1 ring-[#3B2218]/12'
                      }`}
                    >
                      {w.label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {strokesCount > 0 && (
            <div className={`flex items-center gap-2 ${drawingMode ? 'border-t border-[#3B2218]/10 pt-2' : ''}`}>
              <button
                type="button"
                onClick={onUndoStroke}
                className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-[11px] font-bold text-[#2B1810] ring-1 ring-[#3B2218]/12 hover:bg-[#FFF4D1]"
              >
                <Undo2 className="size-3.5" /> Hoàn tác
              </button>
              <button
                type="button"
                onClick={onClearStrokes}
                className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-[11px] font-bold text-[#A62C1E] ring-1 ring-[#A62C1E]/20 hover:bg-[#A62C1E] hover:text-white"
              >
                <Trash2 className="size-3.5" /> Xóa hết nét
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
