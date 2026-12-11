import { LogOut, Settings } from 'lucide-react'
import type { ReactNode } from 'react'

export function CaptureRoomHeader({
  mode, status, complete, compact, settingsLabel, settingsOpen, onSettings, exitLabel = 'Thoát phòng',
  onExit, statusAction, detail,
}: {
  mode: string
  status: string
  complete?: boolean
  compact: boolean
  settingsLabel: string
  settingsOpen: boolean
  onSettings: () => void
  exitLabel?: string
  onExit?: () => void
  statusAction?: ReactNode
  detail?: ReactNode
}) {
  return (
    <header className={`capture-room-header silver-panel w-full shrink-0 ${compact
      ? `rounded-b-xl px-2 ${detail ? 'capture-live-header' : ''}`
      : 'rounded-2xl px-4 py-2'}`}>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1">
        <div className="flex min-w-0 items-center gap-1.5">
          {!compact && detail && <div className="hidden lg:block">{detail}</div>}
          <span role="status" className={`text-[11px] leading-tight font-bold tabular-nums ${complete ? 'text-emerald-900' : ''}`}>
            {status}
          </span>
          {statusAction}
        </div>
        <h1 className={`font-editorial text-2xl leading-none font-bold ${compact ? '' : 'sm:text-3xl'}`}>{mode}</h1>
        <div className="flex items-center justify-self-end gap-0.5">
          <button type="button" aria-label={settingsLabel} title={settingsLabel} aria-haspopup="dialog" aria-expanded={settingsOpen}
            onClick={onSettings} className="grid size-11 place-items-center rounded-lg hover:bg-white/85">
            <Settings className="size-5" />
          </button>
          {onExit && (
            <button type="button" aria-label={exitLabel} title={exitLabel} onClick={onExit}
              className="grid size-11 place-items-center rounded-lg text-[#9e1a22] hover:bg-white/85">
              <LogOut className="size-4" />
            </button>
          )}
        </div>
      </div>
      {detail && (
        <div className={`capture-live-invite py-1 ${compact
          ? '-mx-2 rounded-b-xl border-t border-white/10 bg-[#171514] px-3'
          : 'mt-1 border-t border-black/10 px-1 lg:hidden'}`}>
          {detail}
        </div>
      )}
    </header>
  )
}
