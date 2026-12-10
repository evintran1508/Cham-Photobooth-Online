import type { FrameTheme } from '../../lib/frames'

export function FrameDecorationOverlay({ theme }: { theme: FrameTheme }) {
  if (theme.pattern === 'newspaper-zine') {
    return (
      <>
        <div
          className="pointer-events-none absolute inset-[6px] z-20 border-2"
          style={{ borderColor: theme.accent }}
        />
        <div
          className="pointer-events-none absolute inset-[10px] z-20 border"
          style={{ borderColor: theme.accent }}
        />
      </>
    )
  }

  return null
}
