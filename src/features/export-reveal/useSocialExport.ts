import { useCallback, useEffect, useRef, useState } from 'react'
import {
  getSocialExportFilenameBase,
  renderSocialCardBlob,
  type SocialBackdrop,
  type SocialCardSource,
  type SocialFormat,
} from '../../lib/socialExport'

interface UseSocialExportOptions {
  sourceKey: string | null
  originalBlob: Blob | null
  originalUrl: string
  baseFilename: string
  resolveSource: () => Promise<SocialCardSource | null> | SocialCardSource | null
}

interface SocialSelection {
  ownerKey: string | null
  format: SocialFormat
  backdrop: SocialBackdrop
}

interface RenderedSocialCard {
  key: string
  blob: Blob
  url: string
}

export function useSocialExport({
  sourceKey,
  originalBlob,
  originalUrl,
  baseFilename,
  resolveSource,
}: UseSocialExportOptions) {
  const resolveSourceRef = useRef(resolveSource)
  useEffect(() => {
    resolveSourceRef.current = resolveSource
  })

  const [selection, setSelection] = useState<SocialSelection>({
    ownerKey: null,
    format: 'original',
    backdrop: 'ambient',
  })
  const [rendered, setRendered] = useState<RenderedSocialCard | null>(null)

  const format: SocialFormat = selection.ownerKey === sourceKey ? selection.format : 'original'
  const backdrop: SocialBackdrop = selection.ownerKey === sourceKey ? selection.backdrop : 'ambient'

  const setFormat = useCallback(
    (next: SocialFormat) => {
      setSelection((prev) => ({
        ownerKey: sourceKey,
        format: next,
        backdrop: prev.ownerKey === sourceKey ? prev.backdrop : 'ambient',
      }))
    },
    [sourceKey],
  )

  const setBackdrop = useCallback(
    (next: SocialBackdrop) => {
      setSelection((prev) => ({
        ownerKey: sourceKey,
        format: prev.ownerKey === sourceKey ? prev.format : 'original',
        backdrop: next,
      }))
    },
    [sourceKey],
  )

  const resetFormat = useCallback(() => {
    setSelection({ ownerKey: sourceKey, format: 'original', backdrop: 'ambient' })
  }, [sourceKey])

  const renderKey = sourceKey && format !== 'original' ? `${sourceKey}:${format}:${backdrop}` : null

  useEffect(() => {
    if (!renderKey || format === 'original') return
    let alive = true
    let nextUrl = ''

    const run = async () => {
      const source = await resolveSourceRef.current()
      if (!alive || !source) return
      const blob = await renderSocialCardBlob(source, format, backdrop)
      if (!alive) return
      nextUrl = URL.createObjectURL(blob)
      setRendered({ key: renderKey, blob, url: nextUrl })
    }

    void run().catch(() => {})
    return () => {
      alive = false
      if (nextUrl) URL.revokeObjectURL(nextUrl)
    }
  }, [renderKey, format, backdrop])

  const isRendering = Boolean(renderKey) && rendered?.key !== renderKey
  const activeBlob =
    format === 'original'
      ? originalBlob
      : rendered?.key === renderKey
        ? rendered.blob
        : originalBlob
  const activeUrl =
    format === 'original'
      ? originalUrl
      : rendered?.key === renderKey
        ? rendered.url
        : originalUrl
  const cacheKey = `${sourceKey ?? 'none'}:${format}:${format === 'original' ? 'none' : backdrop}`
  const activeBase = getSocialExportFilenameBase(baseFilename, format)

  return {
    format,
    backdrop,
    setFormat,
    setBackdrop,
    resetFormat,
    cacheKey,
    isRendering,
    activeBlob,
    activeUrl,
    activeBase,
  }
}
