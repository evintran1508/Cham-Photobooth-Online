import type { ReactNode } from 'react'

export function CaptureDock({ compact, quickActions, pose, children }: {
  compact: boolean
  quickActions?: ReactNode
  pose?: ReactNode
  children: ReactNode
}) {
  const showPose = !compact && Boolean(pose)
  return (
    <div role="region" aria-label="Điều khiển chụp"
      className={`capture-dock silver-panel ${compact
        ? 'mobile-capture-dock rounded-t-xl'
        : `col-start-1 row-start-2 grid items-stretch rounded-2xl ${showPose ? 'grid-cols-[minmax(max-content,3fr)_minmax(0,2fr)]' : ''}`}`}>
      <div className="capture-actions flex items-center gap-2">
        {quickActions && <div className="capture-quick flex shrink-0 items-center gap-1">{quickActions}</div>}
        <div className={`capture-primary flex items-center justify-center gap-1 md:gap-2 ${compact ? 'flex-wrap' : 'flex-nowrap'}`}>
          {children}
        </div>
      </div>
      {showPose && (
        <div className="capture-desktop-pose flex min-w-0 items-center justify-center border-l border-black/10 p-2">
          {pose}
        </div>
      )}
    </div>
  )
}
