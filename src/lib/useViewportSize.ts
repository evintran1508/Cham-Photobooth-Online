import { useEffect, useState } from 'react'

export interface ViewportSize {
  width: number
  height: number
}

function readViewportSize(): ViewportSize {
  if (typeof window === 'undefined') {
    return { width: 1280, height: 800 }
  }
  return {
    width: window.innerWidth,
    height: window.innerHeight,
  }
}

export function useViewportSize(): ViewportSize {
  const [size, setSize] = useState<ViewportSize>(readViewportSize)

  useEffect(() => {
    const handleResize = () => {
      const next = readViewportSize()
      setSize((prev) =>
        prev.width === next.width && prev.height === next.height ? prev : next,
      )
    }

    window.addEventListener('resize', handleResize)
    return () => {
      window.removeEventListener('resize', handleResize)
    }
  }, [])

  return size
}

export function computePreviewScale(
  width: number,
  height: number,
  viewport: ViewportSize,
  desktopMaxW = 350,
): number {
  const { width: vw, height: vh } = viewport
  let maxW: number
  let maxH: number

  if (vw < 640) {
    maxW = Math.max(180, Math.min(340, vw - 76))
    maxH = Math.max(260, Math.min(480, Math.round(vh * 0.56)))
  } else if (vw < 768) {
    maxW = Math.max(220, Math.min(350, vw - 116))
    maxH = Math.max(280, Math.min(500, Math.round(vh * 0.58)))
  } else if (vw < 1024) {
    maxW = Math.max(200, Math.min(280, Math.round(vw * 0.34)))
    maxH = Math.max(300, Math.min(500, vh - 210))
  } else {
    maxW = desktopMaxW
    maxH = Math.max(320, Math.min(540, vh - 200))
  }

  return Math.min(maxW / width, maxH / height)
}
