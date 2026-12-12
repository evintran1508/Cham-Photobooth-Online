import { Eye, EyeOff, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { COUPLE_IDS, poseImage, shuffled, SOLO_IDS, type PoseRound } from './presets'
import { PosePromptModal } from './PosePromptModal'
import { useBooth } from '../../store'

interface Props {
  rounds: PoseRound[]
  cell: number | null
  shots: Record<number, string>
  shooting: boolean
  shared?: boolean
  embedded?: boolean
  promptOnMount?: boolean
  onChange?: (rounds: PoseRound[]) => void
}

export function PoseGuide({ rounds, cell, shots, shooting, shared, embedded, promptOnMount = true, onChange }: Props) {
  const enabled = useBooth((s) => s.poseGuideEnabled)
  const update = useBooth((s) => s.setPoseGuideEnabled)
  const [prompt, setPrompt] = useState(promptOnMount)
  const [coupleTab, setCoupleTab] = useState(false)
  const [previewId, setPreviewId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [custom, setCustom] = useState<{ id: string; couple: boolean }[]>([])
  const enlarged = useRef<HTMLDialogElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const round = rounds.find((r) => cell !== null && r.cells.includes(cell))
  const side = round && cell !== null ? round.cells.indexOf(cell) : 0
  const paired = round?.cells.length === 2
  const isSharedCouple = paired && round.images.length === 1
  const current = round?.images[isSharedCouple ? 0 : side]
  const isCouplePose =
    Boolean(current) &&
    (COUPLE_IDS.includes(current!) || custom.some((p) => p.couple && p.id === current))
  const partnerTaken = paired && Boolean(shots[round.cells[1 - side]])
  const pairedCell = paired ? round.cells[1 - side] : null
  const canEdit = Boolean(onChange) && !shooting && !(isSharedCouple && partnerTaken)
  const setEnabled = (value: boolean) => {
    update(value)
    setPrompt(false)
  }

  useEffect(() => {
    dialog.current?.close()
    enlarged.current?.close()
  }, [shooting, cell, pairedCell])

  if (!round || !current || cell === null) return null

  const toggleLabel = enabled ? 'Tắt gợi ý tạo dáng' : 'Bật gợi ý tạo dáng'
  const choices = (asCouple: boolean) => [
    ...(asCouple ? COUPLE_IDS : SOLO_IDS),
    ...custom.filter((p) => p.couple === asCouple).map((p) => p.id),
  ]
  const select = (id: string, asCouple: boolean) => {
    if (!canEdit || !onChange) return
    const shareAcrossPair = asCouple && paired && !partnerTaken
    const images =
      !paired || shareAcrossPair
        ? [id]
        : round.cells.map((_, i) => {
            if (i === side) return id
            return isSharedCouple ? SOLO_IDS.find((other) => other !== id)! : round.images[i]
          })
    onChange(rounds.map((r) => (r === round ? { ...r, images } : r)))
    dialog.current?.close()
  }

  const upload = async (file: File) => {
    try {
      const image = await createImageBitmap(file)
      const scale = Math.min(1, 200 / Math.max(image.width, image.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(image.width * scale))
      canvas.height = Math.max(1, Math.round(image.height * scale))
      canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
      image.close()
      const id = canvas.toDataURL('image/jpeg', 0.55)
      if (id.length > 30000) throw new Error()
      if (!dialog.current?.open) return
      setCustom((prev) => [
        ...prev.filter((p) => p.id !== id || p.couple !== coupleTab),
        { id, couple: coupleTab },
      ])
      select(id, coupleTab)
    } catch {
      setError('Không đọc được ảnh. Bạn thử chọn ảnh khác nhé.')
    }
  }

  return (
    <>
      <PosePromptModal
        open={prompt}
        online={paired}
        onAccept={() => setEnabled(true)}
        onDecline={() => setEnabled(false)}
      />
      <aside aria-label="Gợi ý tạo dáng" className="flex min-w-0 items-center justify-center gap-2">
        {enabled && (
          <button
            type="button"
            aria-label="Mở menu ảnh tạo dáng"
            aria-haspopup="dialog"
            disabled={shooting}
            className="flex min-h-11 min-w-11 max-w-[calc(100%_-_3.25rem)] items-center justify-center rounded-md"
            onClick={() => {
              setCoupleTab(isSharedCouple || isCouplePose)
              setError('')
              dialog.current?.showModal()
            }}
          >
            <img
              src={poseImage(current)}
              alt={isSharedCouple || isCouplePose ? 'Mẫu tạo dáng cho hai người' : 'Mẫu tạo dáng một người'}
              className={embedded
                ? 'capture-pose-preview block h-auto max-h-20 w-auto max-w-28 rounded-md'
                : 'block h-auto max-h-[30dvh] w-auto max-w-full rounded-md sm:max-h-[40dvh]'}
            />
          </button>
        )}
        <button
          type="button"
          aria-label={toggleLabel}
          title={toggleLabel}
          className={
            embedded
              ? 'grid size-11 shrink-0 place-items-center rounded-lg bg-[#281517] text-white transition-colors hover:bg-[#482427]'
              : 'grid size-11 shrink-0 place-items-center rounded-full bg-white/90 text-[#4e090d] hover:bg-white'
          }
          onClick={() => setEnabled(!enabled)}
        >
          {enabled ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </aside>
      <dialog
        ref={enlarged}
        aria-label="Ảnh mẫu tạo dáng"
        onClose={() => setPreviewId(null)}
        className="fixed inset-0 m-auto max-w-[96vw] bg-[#261819] p-2 text-white backdrop:bg-black/70"
      >
        <img
          src={poseImage(previewId ?? current)}
          alt="Ảnh mẫu tạo dáng phóng lớn"
          className="block h-auto max-h-[84dvh] w-auto max-w-full"
        />
        <button
          type="button"
          aria-label="Đóng"
          title="Đóng"
          className="mt-2 ml-auto inline-flex min-h-11 size-11 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-white text-xs font-bold text-[#171514] sm:h-auto sm:w-auto sm:px-3 sm:py-1.5"
          onClick={() => {
            setPreviewId(null)
            enlarged.current?.close()
          }}
        >
          <X className="size-3.5 shrink-0" />
          <span className="hidden sm:inline">Đóng</span>
        </button>
      </dialog>
      <dialog
        ref={dialog}
        aria-label="Chọn pose"
        className="silver-panel fixed inset-0 m-auto max-h-[85dvh] w-[min(92vw,32rem)] space-y-4 overflow-y-auto rounded-2xl p-4 backdrop:bg-black/60"
      >
        <div className="flex items-center justify-between">
          <strong>{canEdit ? 'Chọn pose' : 'Xem mẫu pose'}</strong>
          <button
            type="button"
            aria-label="Đóng"
            title="Đóng"
            onClick={() => dialog.current?.close()}
            className="inline-flex size-8 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full bg-white/80 text-xs font-bold text-[#171514] ring-1 ring-black/10 hover:bg-white sm:h-auto sm:w-auto sm:px-3 sm:py-1.5"
          >
            <X className="size-3.5 shrink-0" />
            <span className="hidden sm:inline">Đóng</span>
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {[false, true].map((pair) => (
            <button
              type="button"
              key={String(pair)}
              aria-pressed={coupleTab === pair}
              onClick={() => setCoupleTab(pair)}
              className="rounded-full bg-white/80 px-3.5 py-1.5 text-xs font-bold text-[#171514] ring-1 ring-black/10 transition hover:bg-white aria-pressed:bg-[#53090e] aria-pressed:text-white"
            >
              {pair ? 'Pose đôi' : 'Pose một người'}
            </button>
          ))}
        </div>
        <div className="grid max-h-[42dvh] grid-cols-3 gap-2 overflow-y-auto p-1 sm:grid-cols-4">
          {choices(coupleTab).map((id, i) => (
            <button
              key={id}
              type="button"
              aria-label={`${canEdit ? 'Chọn' : 'Xem'} mẫu ${i + 1}`}
              aria-pressed={current === id}
              onClick={() => {
                if (canEdit) {
                  select(id, coupleTab)
                } else {
                  setPreviewId(id)
                  enlarged.current?.showModal()
                }
              }}
              className="overflow-hidden rounded-lg aria-pressed:ring-2 aria-pressed:ring-[#9e1a22]"
            >
              <img
                src={poseImage(id)}
                alt=""
                className="aspect-square w-full bg-black/5 object-contain"
              />
            </button>
          ))}
        </div>
        {canEdit ? (
          <div className="flex flex-wrap gap-3 text-sm font-semibold">
            <button
              type="button"
              onClick={() =>
                select(shuffled(choices(coupleTab).filter((id) => id !== current))[0], coupleTab)
              }
            >
              Đổi ngẫu nhiên
            </button>
            <label className="cursor-pointer">
              {shared ? 'Thêm ảnh mẫu cho hai người' : 'Thêm ảnh riêng'}
              <input
                className="sr-only"
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) void upload(file)
                  e.target.value = ''
                }}
              />
            </label>
          </div>
        ) : (
          <p className="text-xs font-medium text-[#4a433d]">
            Bấm vào từng mẫu để phóng to xem chi tiết.
          </p>
        )}
        <button
          type="button"
          onClick={() => {
            dialog.current?.close()
            setEnabled(false)
          }}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-xs font-bold hover:bg-white"
        >
          <EyeOff className="size-4" /> Ẩn gợi ý
        </button>
        {error && <p role="alert">{error}</p>}
      </dialog>
    </>
  )
}
