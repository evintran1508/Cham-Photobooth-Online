import { LogOut, Settings } from 'lucide-react'
import type { ReactNode } from 'react'

export function CaptureRoomHeader({
  mode, status, complete, compact, settingsLabel, settingsOpen, onSettings, exitLabel = 'Thoát phòng',
  onExit, statusAction, headerActions, detail,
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
  headerActions?: ReactNode
  detail?: ReactNode
}) {
  return (
    <header className={`capture-room-header silver-panel w-full shrink-0 ${compact
      ? `rounded-b-xl px-2 ${detail ? 'capture-live-header' : ''}`
      : 'rounded-2xl px-4 py-2'}`}>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1">
        <div className="flex min-w-0 items-center gap-1.5">
          <span role="status" className={`text-[11px] leading-tight font-bold tabular-nums ${complete ? 'text-emerald-900' : ''}`}>
            {status}
          </span>
          {statusAction}
        </div>
        <h1 className={`font-editorial text-2xl leading-none font-bold ${compact ? '' : 'sm:text-3xl'}`}>{mode}</h1>
        <div className="flex items-center justify-self-end gap-0.5">
          {headerActions}
          <button type="button" aria-label={settingsLabel} title={settingsLabel} aria-haspopup="dialog" aria-expanded={settingsOpen}
            onClick={onSettings} className="grid size-11 place-items-center rounded-lg hover:bg-white/85">
            <Settings className="size-5" />
          </button>
          {onExit && (
            <button type="button" aria-label={exitLabel} title={exitLabel} onClick={onExit}
              className="grid size-11 place-items-center rounded-lg text-[#3B2218] hover:bg-[#FAF5ED]">
              <LogOut className="size-4" />
            </button>
          )}
        </div>
      </div>
      {detail && (
        <div className={`capture-live-invite border-t border-[#F1E6D6]/12 bg-[#26150E] py-1 ${compact
          ? '-mx-2 rounded-b-xl px-3'
          : '-mx-4 -mb-2 mt-1 rounded-b-2xl px-4'}`}>
          {detail}
        </div>
      )}
    </header>
  )
}
