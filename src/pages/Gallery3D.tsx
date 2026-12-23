import {
  ArrowLeft,
  ArrowRight,
  Box,
  Camera,
  Check,
  Copy,
  Film,
  QrCode,
  Search,
  Trash2,
  X,
  ZoomIn,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { CopyTextButton } from '../components/CopyTextButton'
import { PhotoDownloads } from '../components/PhotoDownloads'
import { PhotoViewer } from '../components/PhotoViewer'
import { SaveSettingsButton } from '../components/SaveSettingsButton'
import { SocialExportControls } from '../components/SocialExportControls'
import { VideoPreviewDialog } from '../components/VideoPreviewDialog'
import { useSocialExport } from '../features/export-reveal/useSocialExport'
import { MAX_3D_SLOTS } from '../features/gallery-3d/galleryMath'
import { Gallery3DScene, type PillState } from '../features/gallery-3d/Gallery3DScene'
import '../features/gallery-3d/gallery3d.css'
import { recordToGalleryItem, type Gallery3DItem } from '../features/gallery-3d/types'
import { createQrExport } from '../lib/api'
import {
  copyPngBlobToClipboard,
  supportsClipboardImageWrite,
  triggerBlobDownload,
} from '../lib/photoDownload'
import {
  clearSavedStrips,
  deleteSavedStrip,
  HISTORY_CHANGED_EVENT,
  listSavedStrips,
} from '../lib/savedHistory'
import { loadImageFromUrl } from '../lib/socialExport'

type ActiveView = 'gallery' | 'list' | 'detail'

interface Gallery3DProps {
  initialView?: 'gallery' | 'list'
}

export default function Gallery3D({ initialView = 'gallery' }: Gallery3DProps) {
  const nav = useNavigate()
  const shellRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLElement>(null)
  const sceneRef = useRef<Gallery3DScene | null>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const pageRef = useRef<HTMLElement>(null)
  const heroFrameRef = useRef<HTMLButtonElement>(null)
  const qrDialogRef = useRef<HTMLDialogElement>(null)
  const deleteDialogRef = useRef<HTMLDialogElement>(null)
  const revealTimerRef = useRef<number | null>(null)
  const detailImageCacheRef = useRef<{ id: string; url: string; img: HTMLImageElement } | null>(null)
  const itemUrlsRef = useRef<string[]>([])
  const cellUrlsRef = useRef<string[]>([])
  const videoUrlRef = useRef<string | null>(null)
  const selectedItemIdxRef = useRef<number | null>(null)
  const prevInitialViewRef = useRef(initialView)

  const [items, setItems] = useState<Gallery3DItem[]>([])
  const [loading, setLoading] = useState(true)
  const [webglError, setWebglError] = useState(false)

  const [view, setView] = useState<ActiveView>(initialView)
  const [detailOrigin, setDetailOrigin] = useState<'gallery' | 'list'>(initialView)
  const [entered, setEntered] = useState(false)
  const [focusedItemIdx, setFocusedItemIdx] = useState<number | null>(null)
  const [awayFromPhotos, setAwayFromPhotos] = useState(false)
  const [selectedItemIdx, setSelectedItemIdx] = useState<number | null>(null)
  const [lastViewedIdx, setLastViewedIdx] = useState(0)
  const [detailsRevealed, setDetailsRevealed] = useState(false)
  const [heroHiddenForFlyer, setHeroHiddenForFlyer] = useState(false)
  const [pill, setPill] = useState<PillState>({ visible: false, x: 0, y: 0 })
  const [cursorStyle, setCursorStyle] = useState<'grab' | 'grabbing' | 'pointer'>('grab')

  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCellUrls, setSelectedCellUrls] = useState<string[]>([])
  const [selectedCellOwnerId, setSelectedCellOwnerId] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [deleteModal, setDeleteModal] = useState<
    { kind: 'single'; item: Gallery3DItem } | { kind: 'all' } | null
  >(null)
  const [deleting, setDeleting] = useState(false)

  const [qrState, setQrState] = useState<'idle' | 'uploading' | 'ready'>('idle')
  const [qrData, setQrData] = useState<{
    itemId: string
    cacheKey: string
    url: string
    qrImage: string
    hasVideo: boolean
  } | null>(null)

  const [videoOpen, setVideoOpen] = useState(false)
  const [videoModal, setVideoModal] = useState<{
    title: string
    url: string
    blob: Blob
    ext: 'mp4' | 'webm'
    filename: string
  } | null>(null)

  const [zoomed, setZoomed] = useState<{
    src: string
    title: string
    blob: Blob
    filename: string
  } | null>(null)

  const canCopyImage = supportsClipboardImageWrite()

  const revokeItemUrls = useCallback(() => {
    for (const u of itemUrlsRef.current) URL.revokeObjectURL(u)
    itemUrlsRef.current = []
  }, [])

  const revokeCellUrls = useCallback(() => {
    for (const u of cellUrlsRef.current) URL.revokeObjectURL(u)
    cellUrlsRef.current = []
  }, [])

  const revokeVideoUrl = useCallback(() => {
    if (videoUrlRef.current) {
      URL.revokeObjectURL(videoUrlRef.current)
      videoUrlRef.current = null
    }
  }, [])

  const syncCellUrlsForItem = useCallback(
    (item: Gallery3DItem | null) => {
      revokeCellUrls()
      if (!item || item.cellBlobs.length === 0) {
        setSelectedCellOwnerId(null)
        setSelectedCellUrls([])
        return
      }
      const urls = item.cellBlobs.map((b) => URL.createObjectURL(b))
      cellUrlsRef.current = urls
      setSelectedCellOwnerId(item.id)
      setSelectedCellUrls(urls)
    },
    [revokeCellUrls],
  )

  useEffect(() => {
    selectedItemIdxRef.current = selectedItemIdx
  }, [selectedItemIdx])

  useEffect(() => {
    if (prevInitialViewRef.current === initialView) return
    prevInitialViewRef.current = initialView
    if (webglError && initialView === 'gallery') return
    queueMicrotask(() => {
      setDeleteModal(null)
      setView(initialView)
    })
  }, [initialView, webglError])

  const loadGalleryData = useCallback(async () => {
    try {
      const records = await listSavedStrips()
      const nextItems: Gallery3DItem[] =
        records.length > 0
          ? records.map((rec, idx) => recordToGalleryItem(rec, records.length - idx))
          : []

      revokeItemUrls()
      itemUrlsRef.current = nextItems.map((it) => it.stripUrl)
      setItems(nextItems)
      setLoading(false)
      setQrData((prev) => (prev && nextItems.some((it) => it.id === prev.itemId) ? prev : null))

      const curIdx = selectedItemIdxRef.current
      if (curIdx !== null && curIdx < nextItems.length) {
        syncCellUrlsForItem(nextItems[curIdx])
        setSelectedItemIdx(curIdx)
      } else {
        syncCellUrlsForItem(null)
        setSelectedItemIdx(null)
      }
    } catch {
      revokeItemUrls()
      setItems([])
      setLoading(false)
      setQrData(null)
      syncCellUrlsForItem(null)
      setSelectedItemIdx(null)
    }
  }, [revokeItemUrls, syncCellUrlsForItem])

  useEffect(() => {
    const startTimer = window.setTimeout(() => {
      void loadGalleryData()
    }, 0)
    const onHistoryChange = () => {
      void loadGalleryData()
    }
    window.addEventListener(HISTORY_CHANGED_EVENT, onHistoryChange)
    return () => {
      window.clearTimeout(startTimer)
      window.removeEventListener(HISTORY_CHANGED_EVENT, onHistoryChange)
      revokeItemUrls()
      revokeCellUrls()
      revokeVideoUrl()
      if (revealTimerRef.current !== null) window.clearTimeout(revealTimerRef.current)
    }
  }, [loadGalleryData, revokeItemUrls, revokeCellUrls, revokeVideoUrl])

  useEffect(() => {
    const dialog = qrDialogRef.current
    if (!dialog) return
    if (qrState === 'ready' && qrData && !dialog.open) dialog.showModal()
    else if (qrState !== 'ready' && dialog.open) dialog.close()
  }, [qrData, qrState])

  useEffect(() => {
    const dialog = deleteDialogRef.current
    if (!dialog) return
    if (deleteModal && !dialog.open) dialog.showModal()
    else if (!deleteModal && dialog.open) dialog.close()
  }, [deleteModal])

  const closeVideoModal = useCallback(() => {
    setVideoOpen(false)
    setVideoModal(null)
    revokeVideoUrl()
  }, [revokeVideoUrl])

  const selectedItem =
    selectedItemIdx !== null && items[selectedItemIdx] ? items[selectedItemIdx] : null
  const activeCellUrls =
    selectedItem && selectedCellOwnerId === selectedItem.id ? selectedCellUrls : []

  const social = useSocialExport({
    sourceKey: view === 'detail' && selectedItem ? selectedItem.id : null,
    originalBlob: selectedItem?.stripBlob ?? null,
    originalUrl: selectedItem?.stripUrl ?? '',
    baseFilename: selectedItem ? `cham-${selectedItem.createdAt}` : 'cham',
    resolveSource: async () => {
      if (!selectedItem) return null
      const cached = detailImageCacheRef.current
      if (cached && cached.id === selectedItem.id && cached.url === selectedItem.stripUrl) {
        return cached.img
      }
      const img = await loadImageFromUrl(selectedItem.stripUrl)
      detailImageCacheRef.current = { id: selectedItem.id, url: selectedItem.stripUrl, img }
      return img
    },
  })

  const isReducedMotion = useCallback(() => {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  }, [])

  const runFlyer = useCallback(
    (sourceRect: DOMRect | null, imageUrl: string) => {
      const shell = shellRef.current
      const heroFrame = heroFrameRef.current
      if (!sourceRect || !shell || !heroFrame || isReducedMotion()) {
        setHeroHiddenForFlyer(false)
        return
      }

      const targetRect = heroFrame.getBoundingClientRect()
      if (targetRect.width <= 0 || targetRect.height <= 0) {
        setHeroHiddenForFlyer(false)
        return
      }

      setHeroHiddenForFlyer(true)
      const flyer = document.createElement('div')
      flyer.style.position = 'fixed'
      flyer.style.left = `${sourceRect.left}px`
      flyer.style.top = `${sourceRect.top}px`
      flyer.style.width = `${sourceRect.width}px`
      flyer.style.height = `${sourceRect.height}px`
      flyer.style.zIndex = '60'
      flyer.style.pointerEvents = 'none'
      flyer.style.transformOrigin = 'top left'
      flyer.style.backgroundColor = '#F5ECE0'
      flyer.style.boxShadow = '0 14px 36px rgba(0,0,0,0.45)'
      flyer.style.backgroundImage = `url("${imageUrl}")`
      flyer.style.backgroundSize = 'contain'
      flyer.style.backgroundPosition = 'center'
      flyer.style.backgroundRepeat = 'no-repeat'
      shell.appendChild(flyer)

      const dx = targetRect.left - sourceRect.left
      const dy = targetRect.top - sourceRect.top
      const sx = targetRect.width / Math.max(1, sourceRect.width)
      const sy = targetRect.height / Math.max(1, sourceRect.height)

      const anim = flyer.animate(
        [
          { transform: 'translate(0px, 0px) scale(1, 1)' },
          { transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` },
        ],
        {
          duration: 300,
          easing: 'cubic-bezier(.25,.75,.25,1)',
          fill: 'forwards',
        },
      )

      const cleanup = () => {
        flyer.remove()
        setHeroHiddenForFlyer(false)
      }
      anim.onfinish = cleanup
      anim.oncancel = cleanup
    },
    [isReducedMotion],
  )

  const openDetailForIndex = useCallback(
    (itemIndex: number, sourceRect: DOMRect | null, origin: 'gallery' | 'list') => {
      const target = items[itemIndex]
      if (!target) return

      const alreadyInDetail = view === 'detail'
      const shouldFly = Boolean(sourceRect) && !alreadyInDetail && !isReducedMotion()

      setDetailOrigin(origin)
      setSelectedItemIdx(itemIndex)
      setLastViewedIdx(itemIndex)
      syncCellUrlsForItem(target)
      setDeleteModal(null)
      setQrState('idle')
      closeVideoModal()
      setView('detail')

      if (pageRef.current) {
        pageRef.current.scrollTo({
          top: 0,
          behavior: isReducedMotion() || !alreadyInDetail ? 'auto' : 'smooth',
        })
      }

      if (revealTimerRef.current !== null) {
        window.clearTimeout(revealTimerRef.current)
      }

      if (isReducedMotion()) {
        setDetailsRevealed(true)
        setHeroHiddenForFlyer(false)
      } else if (shouldFly) {
        setDetailsRevealed(false)
        revealTimerRef.current = window.setTimeout(() => {
          setDetailsRevealed(true)
        }, 240)
      } else {
        setDetailsRevealed(true)
        setHeroHiddenForFlyer(false)
      }

      if (shouldFly && sourceRect) {
        requestAnimationFrame(() => {
          runFlyer(sourceRect, target.stripUrl)
        })
      }
    },
    [closeVideoModal, items, isReducedMotion, runFlyer, syncCellUrlsForItem, view],
  )

  const openDetailRef = useRef(openDetailForIndex)
  useEffect(() => {
    openDetailRef.current = openDetailForIndex
  }, [openDetailForIndex])

  const triggerEnter = useCallback(() => {
    setEntered(true)
    sceneRef.current?.startIntro()
  }, [])

  useEffect(() => {
    const failsafe = window.setTimeout(triggerEnter, 4000)
    return () => window.clearTimeout(failsafe)
  }, [triggerEnter])

  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return

    let scene: Gallery3DScene
    try {
      scene = new Gallery3DScene(stage, {
        onFocusChange: (slot) => {
          setFocusedItemIdx(slot && slot.itemIndex !== null ? slot.itemIndex : null)
          if (slot && slot.itemIndex !== null) setLastViewedIdx(slot.itemIndex)
        },
        onOpenFocused: (itemIndex, rect) => {
          openDetailRef.current(itemIndex, rect, 'gallery')
        },
        onPillChange: (next) => {
          setPill(next)
        },
        onCursorChange: (c) => {
          setCursorStyle(c)
        },
        onAwayFromPhotosChange: (away) => {
          setAwayFromPhotos(away)
        },
        onAssetsReady: () => {
          void document.fonts.ready.finally(() => {
            triggerEnter()
          })
        },
      })
      sceneRef.current = scene
    } catch {
      queueMicrotask(() => {
        setWebglError(true)
        setView('list')
        triggerEnter()
        toast.error('Trình duyệt không hỗ trợ WebGL. Đã chuyển sang chế độ Danh sách.')
      })
      return
    }

    return () => {
      scene.dispose()
      sceneRef.current = null
    }
  }, [triggerEnter])

  useEffect(() => {
    if (!sceneRef.current || loading) return
    void sceneRef.current.setItems(items)
  }, [items, loading])

  useEffect(() => {
    sceneRef.current?.setPaused(view !== 'gallery')
  }, [view])

  const openListView = useCallback(() => {
    setDeleteModal(null)
    setView('list')
    prevInitialViewRef.current = 'list'
    if (window.location.pathname !== '/history') {
      nav('/history', { replace: true })
    }
  }, [nav])

  const backToGallery = useCallback(
    (focusItemIndex?: number) => {
      if (webglError) {
        openListView()
        return
      }
      setView('gallery')
      setDeleteModal(null)
      prevInitialViewRef.current = 'gallery'
      if (window.location.pathname !== '/gallery-3d') {
        nav('/gallery-3d', { replace: true })
      }
      if (typeof focusItemIndex === 'number' && items.length > 0 && focusItemIndex < MAX_3D_SLOTS) {
        const idx = Math.min(Math.max(0, focusItemIndex), items.length - 1)
        setLastViewedIdx(idx)
        window.setTimeout(() => {
          sceneRef.current?.focusItem(idx)
        }, 50)
      }
    },
    [items.length, nav, openListView, webglError],
  )

  const handleBackFromDetail = useCallback(() => {
    if (detailOrigin === 'gallery' && !webglError) {
      backToGallery(selectedItemIdx ?? lastViewedIdx)
    } else {
      openListView()
    }
  }, [backToGallery, detailOrigin, lastViewedIdx, openListView, selectedItemIdx, webglError])

  const handleCopyItem = useCallback(
    async (item: Gallery3DItem, targetBlob: Blob) => {
      if (!canCopyImage) {
        toast.error('Trình duyệt chưa hỗ trợ sao chép ảnh trực tiếp.')
        return
      }
      try {
        await copyPngBlobToClipboard(targetBlob)
        setCopiedId(item.id)
        window.setTimeout(() => {
          setCopiedId((cur) => (cur === item.id ? null : cur))
        }, 2000)
      } catch {
        toast.error('Không sao chép được ảnh. Hãy dùng nút Tải ảnh.')
      }
    },
    [canCopyImage],
  )

  const handleOpenQr = useCallback(
    async (item: Gallery3DItem, targetBlob: Blob, cacheKey: string) => {
      if (qrData && qrData.cacheKey === cacheKey) {
        setQrState('ready')
        return
      }
      setQrState('uploading')
      try {
        const attachedVideo = item.videoBlob
          ? { blob: item.videoBlob, ext: item.videoExt ?? ('mp4' as const) }
          : null
        const exported = await createQrExport(targetBlob, attachedVideo)
        const { toDataURL } = await import('qrcode')
        const qrImage = await toDataURL(exported.url, { width: 360, margin: 4 })
        setQrData({
          itemId: item.id,
          cacheKey,
          url: exported.url,
          qrImage,
          hasVideo: Boolean(attachedVideo),
        })
        setQrState('ready')
      } catch {
        setQrState('idle')
        toast.error('Chưa tạo được mã QR tải ảnh. Hãy thử lại hoặc dùng nút Tải ảnh.')
      }
    },
    [qrData],
  )

  const handleOpenVideo = useCallback(
    (item: Gallery3DItem) => {
      if (!item.videoBlob) return
      const ext = item.videoExt ?? 'mp4'
      revokeVideoUrl()
      const url = URL.createObjectURL(item.videoBlob)
      videoUrlRef.current = url
      setVideoModal({
        title: item.title,
        url,
        blob: item.videoBlob,
        ext,
        filename: `cham-${item.createdAt}-bts.${ext}`,
      })
      setVideoOpen(true)
    },
    [revokeVideoUrl],
  )

  const handleConfirmDelete = useCallback(async () => {
    if (!deleteModal || deleting) return
    setDeleting(true)
    try {
      if (deleteModal.kind === 'all') {
        await clearSavedStrips()
        setQrData(null)
        setDeleteModal(null)
        toast.success('Đã xóa tất cả bộ ảnh đã lưu.')
        if (view === 'detail') {
          openListView()
        }
        return
      }

      const target = deleteModal.item
      const deletingFromDetail = view === 'detail' && selectedItem?.id === target.id
      await deleteSavedStrip(target.id)
      setDeleteModal(null)
      setQrData((prev) => (prev?.itemId === target.id ? null : prev))
      toast.success('Đã xóa bộ ảnh.')
      if (deletingFromDetail) {
        if (detailOrigin === 'gallery' && !webglError) {
          backToGallery()
        } else {
          openListView()
        }
      }
      // Always stay in the current List view when deleting from a List card
    } catch {
      toast.error(
        deleteModal.kind === 'all' ? 'Không thể xóa kho ảnh.' : 'Không thể xóa bộ ảnh.',
      )
    } finally {
      setDeleting(false)
    }
  }, [
    backToGallery,
    deleteModal,
    deleting,
    detailOrigin,
    openListView,
    selectedItem,
    view,
    webglError,
  ])

  const switchDetailItem = useCallback(
    (direction: 1 | -1) => {
      if (selectedItemIdx === null || items.length <= 1) return
      const nextIdx = (selectedItemIdx + direction + items.length) % items.length
      openDetailForIndex(nextIdx, null, detailOrigin)
    },
    [detailOrigin, items.length, openDetailForIndex, selectedItemIdx],
  )

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (view !== 'list') openListView()
        window.setTimeout(() => searchInputRef.current?.focus(), 40)
        return
      }

      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        if (e.key === 'Escape') {
          ;(e.target as HTMLElement).blur()
        }
        return
      }

      if (e.key === 'Escape') {
        if (zoomed || qrState === 'ready' || videoOpen || deleteModal) return
        if (view === 'detail') {
          handleBackFromDetail()
          return
        }
        if (view === 'list') {
          backToGallery()
          return
        }
        if (focusedItemIdx !== null) {
          sceneRef.current?.stepBack()
        }
        return
      }

      if (view === 'gallery' && !zoomed) {
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
          e.preventDefault()
          sceneRef.current?.step(1)
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
          e.preventDefault()
          sceneRef.current?.step(-1)
        }
      } else if (view === 'detail' && !zoomed && qrState !== 'ready' && !videoOpen && !deleteModal) {
        if (e.key === 'ArrowRight') {
          e.preventDefault()
          switchDetailItem(1)
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault()
          switchDetailItem(-1)
        }
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    backToGallery,
    deleteModal,
    focusedItemIdx,
    handleBackFromDetail,
    openListView,
    qrState,
    switchDetailItem,
    videoOpen,
    view,
    zoomed,
  ])

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return items.map((item, index) => ({ item, index }))
    return items
      .map((item, index) => ({ item, index }))
      .filter(({ item }) => `${item.title} ${item.dateLabel}`.toLowerCase().includes(q))
  }, [items, searchQuery])

  const relatedItems = useMemo(() => {
    if (selectedItemIdx === null || items.length <= 1) return []
    const out: Array<{ item: Gallery3DItem; index: number }> = []
    for (let i = 0; i < items.length; i++) {
      if (i === selectedItemIdx) continue
      out.push({ item: items[i], index: i })
      if (out.length >= 4) break
    }
    return out
  }, [items, selectedItemIdx])

  const isFocused = focusedItemIdx !== null
  const focusedItem = focusedItemIdx !== null ? items[focusedItemIdx] : null
  const hasSavedVideo = Boolean(selectedItem?.videoBlob)

  return (
    <div ref={shellRef} className={`gallery-3d-shell ${entered ? 'is-entered' : ''}`}>
      {/* 3D WebGL Hall (No top header bar) */}
      <main
        ref={stageRef}
        className={`g3d-stage ${
          cursorStyle === 'grabbing'
            ? 'is-grabbing'
            : cursorStyle === 'pointer'
              ? 'is-pointer'
              : ''
        }`}
        aria-label="Sảnh trưng bày CHẠM GALLERIES"
      />
      <div className="g3d-veil" aria-hidden="true" />

      {/* Minimal Floating Gallery UI Overlay */}
      <div className={`g3d-gui ${view !== 'gallery' ? 'is-hidden' : ''}`}>
        <Link to="/" className="g3d-home-link g3d-intro-nav" style={{ animationDelay: '450ms' }}>
          <ArrowLeft className="h-4 w-4" />
          Trang chủ
        </Link>

        {items.length > 0 && (
          <div className="g3d-arrows">
            <button
              type="button"
              aria-label="Xem ảnh trước"
              onClick={() => sceneRef.current?.step(-1)}
              className="g3d-arrow"
            >
              <ArrowLeft />
            </button>
            <button
              type="button"
              aria-label="Xem ảnh tiếp theo"
              onClick={() => sceneRef.current?.step(1)}
              className="g3d-arrow"
            >
              <ArrowRight />
            </button>
          </div>
        )}

        {isFocused && focusedItem && (
          <div className="g3d-focus-bar">
            <strong>
              {(focusedItemIdx ?? 0) + 1} / {items.length}
            </strong>
            <span>{focusedItem.title}</span>
          </div>
        )}

        {!isFocused && awayFromPhotos && items.length > 0 && (
          <button
            type="button"
            onClick={() => sceneRef.current?.returnToStart()}
            className="g3d-return-photos-btn"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Quay lại bộ ảnh
          </button>
        )}

        <div className="g3d-hint">
          <span className="g3d-mask">
            <span className="g3d-rise" style={{ animationDelay: '250ms' }}>
              {items.length === 0
                ? 'Chưa có bộ ảnh nào'
                : isFocused
                  ? 'Nhấn vào ảnh để mở chi tiết'
                  : 'Cuộn hoặc kéo để dạo quanh'}
            </span>
          </span>
          <span className="g3d-mask">
            <span className="g3d-rise" style={{ animationDelay: '310ms' }}>
              {items.length === 0
                ? 'Mở Danh sách để chụp bộ ảnh mới'
                : isFocused
                  ? 'Dùng mũi tên để chuyển bộ ảnh · Esc để lùi'
                  : 'Nhấn vào khung ảnh để xem gần hơn'}
            </span>
          </span>
        </div>

        <div className="g3d-toggle" role="tablist" aria-label="Chế độ xem">
          <button
            type="button"
            role="tab"
            aria-selected={view === 'gallery'}
            className={view === 'gallery' ? 'is-active' : ''}
            onClick={() => backToGallery()}
          >
            Sảnh 3D
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === 'list'}
            className={view === 'list' ? 'is-active' : ''}
            onClick={openListView}
          >
            Danh sách
          </button>
        </div>

        {/* Borderless underlined link anchored at bottom-right with generous clearance above */}
        <button
          type="button"
          onClick={openListView}
          className="g3d-enter-link g3d-intro-nav"
          style={{ animationDelay: '490ms' }}
        >
          Xem tất cả ảnh →
        </button>

        <div className="g3d-caption">
          <p className="g3d-kicker">
            <span className="g3d-mask">
              <span className="g3d-rise" style={{ animationDelay: '360ms' }}>
                {`PHÒNG TRƯNG BÀY · ${items.length} BỘ ẢNH`}
              </span>
            </span>
          </p>
          <h1 className="g3d-headline">
            <span className="g3d-mask">
              <span className="g3d-rise" style={{ animationDelay: '420ms' }}>
                CHẠM GALLERIES
              </span>
            </span>
          </h1>
        </div>
      </div>

      {/* Floating Cursor Pill */}
      <div
        aria-hidden="true"
        className={`g3d-pill ${pill.visible && view === 'gallery' ? 'is-visible' : ''}`}
        style={{ left: `${pill.x}px`, top: `${pill.y}px` }}
      >
        Mở chi tiết ảnh
      </div>

      {/* Polished Cream Detail View (context-aware Back button) */}
      <section
        ref={pageRef}
        id="g3d-page"
        aria-hidden={view !== 'detail'}
        className={`g3d-page ${view === 'detail' ? 'is-open' : ''}`}
      >
        {selectedItem && (
          <div className="mx-auto max-w-4xl space-y-5 px-3.5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[calc(3.5rem+env(safe-area-inset-bottom))] sm:space-y-6 sm:px-6 sm:py-7">
            {/* Top Toolbar */}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleBackFromDetail}
                className="silver-panel inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-bold text-[#2B1810] transition hover:brightness-105 sm:px-4"
              >
                <ArrowLeft className="h-3.5 w-3.5 text-[#3B2218]" />
                <span>Quay lại</span>
              </button>

              {items.length > 1 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Bộ ảnh trước"
                    onClick={() => switchDetailItem(-1)}
                    className="grid size-9 place-items-center rounded-full bg-[#2B1810]/78 text-[#F1E6D6] ring-1 ring-[#F1E6D6]/25 transition hover:bg-[#FFC83D] hover:text-[#2B1810] lg:hidden"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <span className="min-w-[3.25rem] text-center text-xs font-bold text-[#F1E6D6]/85 tabular-nums">
                    {(selectedItemIdx ?? 0) + 1} / {items.length}
                  </span>
                  <button
                    type="button"
                    aria-label="Bộ ảnh tiếp theo"
                    onClick={() => switchDetailItem(1)}
                    className="grid size-9 place-items-center rounded-full bg-[#2B1810]/78 text-[#F1E6D6] ring-1 ring-[#F1E6D6]/25 transition hover:bg-[#FFC83D] hover:text-[#2B1810] lg:hidden"
                  >
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>

            {/* Main Cream Studio Showcase Card with Desktop Side Arrows */}
            <div className="relative">
              {items.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Bộ ảnh trước"
                    title="Bộ ảnh trước"
                    onClick={() => switchDetailItem(-1)}
                    className="hidden lg:grid lg:top-1/2 lg:-left-14 lg:size-11 absolute z-20 -translate-y-1/2 place-items-center rounded-full bg-[#2B1810]/78 text-[#F1E6D6] shadow-md ring-1 ring-[#F1E6D6]/25 backdrop-blur-xs transition hover:scale-105 hover:bg-[#FFC83D] hover:text-[#2B1810]"
                  >
                    <ArrowLeft className="h-4.5 w-4.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Bộ ảnh tiếp theo"
                    title="Bộ ảnh tiếp theo"
                    onClick={() => switchDetailItem(1)}
                    className="hidden lg:grid lg:top-1/2 lg:-right-14 lg:size-11 absolute z-20 -translate-y-1/2 place-items-center rounded-full bg-[#2B1810]/78 text-[#F1E6D6] shadow-md ring-1 ring-[#F1E6D6]/25 backdrop-blur-xs transition hover:scale-105 hover:bg-[#FFC83D] hover:text-[#2B1810]"
                  >
                    <ArrowRight className="h-4.5 w-4.5" />
                  </button>
                </>
              )}

              <div className="silver-panel overflow-hidden rounded-3xl p-4 sm:p-7">
                <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-[minmax(240px,300px)_minmax(0,1fr)] md:gap-8">
                  {/* Left: Framed Strip Preview */}
                  <button
                    ref={heroFrameRef}
                    type="button"
                    onClick={() =>
                      setZoomed({
                        src: social.activeUrl,
                        title: selectedItem.title,
                        blob: social.activeBlob ?? selectedItem.stripBlob,
                        filename: `${social.activeBase}.png`,
                      })
                    }
                    aria-label="Phóng to ảnh"
                    className="group relative mx-auto flex w-full max-w-[300px] items-center justify-center rounded-2xl bg-[#3B2218]/8 p-3.5 ring-1 ring-[#3B2218]/12 transition hover:bg-[#3B2218]/12 sm:p-5"
                  >
                    <img
                      src={social.activeUrl}
                      alt={selectedItem.title}
                      style={{ opacity: heroHiddenForFlyer ? 0 : social.isRendering ? 0.72 : 1 }}
                      className="max-h-[380px] max-w-full w-auto rounded-[3px] object-contain shadow-[0_14px_30px_rgba(38,21,14,0.28)] transition group-hover:brightness-[0.97] sm:max-h-[430px]"
                    />
                    <span className="pointer-events-none absolute right-3 bottom-3 inline-flex items-center gap-1 rounded-full bg-[#2B1810]/82 px-2.5 py-1 text-[11px] font-bold text-[#F1E6D6] shadow-sm backdrop-blur-xs">
                      <ZoomIn className="h-3.5 w-3.5" />
                      Phóng to
                    </span>
                  </button>

                  {/* Right: Factual Info + 2-Tier Actions + Small Photos */}
                  <div className={`g3d-detail-info min-w-0 w-full space-y-5 ${detailsRevealed ? 'is-revealed' : ''}`}>
                    {/* Title & Inline Delete Row */}
                    <div className="flex items-start justify-between gap-3 border-b border-[#3B2218]/12 pb-4">
                      <div className="min-w-0">
                        <h2 className="font-display text-xl leading-tight font-extrabold break-words text-[#2B1810] sm:text-3xl">
                          {selectedItem.title}
                        </h2>
                        <p className="mt-1 text-xs font-medium text-[#63483B]">
                          {selectedItem.dateLabel}
                          {selectedItem.cellBlobs.length > 0
                            ? ` · ${selectedItem.cellBlobs.length} ảnh nhỏ`
                            : ''}
                        </p>
                      </div>

                      <button
                        type="button"
                        aria-label="Xóa bộ ảnh"
                        title="Xóa bộ ảnh"
                        onClick={() => setDeleteModal({ kind: 'single', item: selectedItem })}
                        className="grid size-9 shrink-0 place-items-center rounded-full bg-[#FAF5ED] text-[#A62C1E] ring-1 ring-[#3B2218]/14 transition hover:bg-[#A62C1E] hover:text-white"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <SocialExportControls
                      variant="light"
                      align="start"
                      format={social.format}
                      backdrop={social.backdrop}
                      onChangeFormat={(next) => {
                        social.setFormat(next)
                        setCopiedId(null)
                        setQrState('idle')
                      }}
                      onChangeBackdrop={(next) => {
                        social.setBackdrop(next)
                        setCopiedId(null)
                        setQrState('idle')
                      }}
                    />

                    {/* Tier 1: Download + Share + Copy aligned on one clean row */}
                    <PhotoDownloads
                      key={`${selectedItem.id}-${social.format}`}
                      base={social.activeBase}
                      stripBlob={social.activeBlob ?? selectedItem.stripBlob}
                      disabled={social.isRendering}
                      shareStrip
                      fullWidth
                      extraAction={
                        canCopyImage ? (
                          <button
                            type="button"
                            disabled={social.isRendering}
                            onClick={() =>
                              void handleCopyItem(
                                selectedItem,
                                social.activeBlob ?? selectedItem.stripBlob,
                              )
                            }
                            className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[#FAF5ED] px-3.5 py-2.5 text-xs font-bold text-[#2B1810] ring-1 ring-[#3B2218]/14 transition hover:bg-[#FFF4D1] disabled:opacity-60 sm:flex-none sm:px-4"
                          >
                            {copiedId === selectedItem.id ? (
                              <Check className="size-4 text-emerald-700" />
                            ) : (
                              <Copy className="size-4" />
                            )}
                            {copiedId === selectedItem.id ? 'Đã sao chép' : 'Sao chép'}
                          </button>
                        ) : undefined
                      }
                    />

                    {/* Tier 2: Balanced QR & BTS Capture Video Cards */}
                    <div className={`grid grid-cols-1 gap-2.5 ${hasSavedVideo ? 'sm:grid-cols-2' : ''}`}>
                      <button
                        type="button"
                        disabled={qrState === 'uploading' || social.isRendering}
                        onClick={() =>
                          void handleOpenQr(
                            selectedItem,
                            social.activeBlob ?? selectedItem.stripBlob,
                            social.cacheKey,
                          )
                        }
                        className="flex min-w-0 w-full items-center gap-3 rounded-2xl bg-[#FAF5ED] px-3.5 py-3 text-left text-[#2B1810] ring-1 ring-[#3B2218]/14 transition hover:bg-[#FFF4D1] disabled:cursor-wait disabled:opacity-65"
                      >
                        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#3B2218]/8 text-[#3B2218]">
                          <QrCode className="h-4.5 w-4.5" />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-xs font-bold">
                            {qrState === 'uploading' ? 'Đang tạo…' : 'Xem mã QR'}
                          </span>
                          <span className="block truncate text-[11px] text-[#63483B]">
                            Quét tải nhanh
                          </span>
                        </span>
                      </button>

                      {hasSavedVideo && (
                        <button
                          type="button"
                          onClick={() => handleOpenVideo(selectedItem)}
                          className="flex min-w-0 w-full items-center gap-3 rounded-2xl bg-[#2B1810] px-3.5 py-3 text-left text-[#F1E6D6] shadow-xs transition hover:bg-[#3B2218]"
                        >
                          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#FFC83D]/18 text-[#FFC83D]">
                            <Film className="h-4.5 w-4.5" />
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate text-xs font-bold">Video hậu trường</span>
                            <span className="block truncate text-[11px] text-[#D8C4AE]">
                              Xem & tải {(selectedItem.videoExt ?? 'mp4').toUpperCase()}
                            </span>
                          </span>
                        </button>
                      )}
                    </div>

                    {/* Small Photos Grid */}
                    {activeCellUrls.length > 0 && (
                      <div className="space-y-3 border-t border-[#3B2218]/12 pt-5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#2B1810]">
                            Ảnh nhỏ ({activeCellUrls.length})
                          </span>
                          <span className="text-[11px] text-[#63483B]">Nhấn để phóng to & tải</span>
                        </div>
                        <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
                          {activeCellUrls.map((url, idx) => (
                            <button
                              key={idx}
                              type="button"
                              aria-label={`Phóng to ảnh nhỏ ${idx + 1}`}
                              onClick={() =>
                                setZoomed({
                                  src: url,
                                  title: `${selectedItem.title} · Ảnh ${idx + 1}`,
                                  blob: selectedItem.cellBlobs[idx],
                                  filename: `cham-${selectedItem.createdAt}-anh-${idx + 1}.png`,
                                })
                              }
                              className="group relative aspect-square overflow-hidden rounded-xl bg-[#FAF5ED] ring-1 ring-[#3B2218]/12 transition hover:ring-2 hover:ring-[#FFC83D]"
                            >
                              <img
                                src={url}
                                alt={`Ảnh ${idx + 1}`}
                                className="h-full w-full object-cover"
                              />
                              <span className="absolute inset-0 flex items-center justify-center bg-black/0 transition group-hover:bg-black/25">
                                <ZoomIn className="h-4 w-4 text-white opacity-0 transition group-hover:opacity-100" />
                              </span>
                              <span className="absolute right-1.5 bottom-1.5 rounded bg-black/75 px-1.5 py-0.5 text-[10px] leading-none font-bold text-white tabular-nums">
                                {idx + 1}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Related Collection Row (preserves detailOrigin) */}
            {relatedItems.length > 0 && (
              <div className={`g3d-band-reveal space-y-4 ${detailsRevealed ? 'is-revealed' : ''}`}>
                <h3 className="font-display text-lg font-extrabold text-[#F1E6D6]">Bộ ảnh khác</h3>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
                  {relatedItems.map(({ item, index }) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={(e) => {
                        const imgBox = e.currentTarget.querySelector('.g3d-rel-box')
                        openDetailForIndex(index, imgBox?.getBoundingClientRect() ?? null, detailOrigin)
                      }}
                      className="silver-panel group flex min-w-0 flex-col gap-2.5 overflow-hidden rounded-2xl p-2.5 text-left transition hover:-translate-y-0.5"
                    >
                      <div className="g3d-rel-box flex h-40 w-full items-center justify-center overflow-hidden rounded-xl bg-white/55 p-2 ring-1 ring-black/8">
                        <img
                          src={item.stripUrl}
                          alt={item.title}
                          className="h-full w-auto max-w-full rounded-[2px] object-contain shadow-sm"
                        />
                      </div>
                      <div className="min-w-0 px-0.5">
                        <div className="truncate text-xs font-bold text-[#2B1810]">
                          {item.title}
                        </div>
                        <div className="text-[11px] text-[#63483B]">{item.shortDate}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Classic 2D-Style List View (mirrors old History.tsx) */}
      <section
        id="g3d-list"
        aria-hidden={view !== 'list'}
        className={`g3d-list ${view === 'list' ? 'is-open' : ''}`}
      >
        <div className="mx-auto max-w-5xl space-y-5 px-3.5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[calc(3.5rem+env(safe-area-inset-bottom))] sm:space-y-6 sm:px-6 sm:py-7">
          {/* Top Bar (mirrors old History.tsx) */}
          <div className="flex items-center justify-between gap-2">
            <Link
              to="/"
              className="silver-panel inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-bold text-[#2B1810] transition hover:brightness-105 sm:px-4"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-[#3B2218]" />
              <span>Trang chủ</span>
            </Link>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              {!webglError && (
                <button
                  type="button"
                  onClick={() => backToGallery()}
                  className="btn-gallery-3d shrink-0"
                >
                  <span className="btn-gallery-3d-inner gap-1.5 px-3 py-1.5 text-xs font-bold whitespace-nowrap sm:px-3.5">
                    <Box className="h-3.5 w-3.5 text-[#FFC83D]" />
                    <span>Sảnh 3D</span>
                  </span>
                </button>
              )}

              {items.length > 0 && (
                <button
                  type="button"
                  onClick={() => setDeleteModal({ kind: 'all' })}
                  aria-label="Xóa tất cả"
                  title="Xóa tất cả"
                  className="inline-flex size-9 shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#F1E6D6]/14 text-xs font-bold text-[#F1E6D6] ring-1 ring-[#F1E6D6]/25 transition hover:bg-[#A62C1E] hover:text-white hover:ring-[#A62C1E] sm:w-auto sm:px-3.5"
                >
                  <Trash2 className="h-3.5 w-3.5 shrink-0" />
                  <span className="hidden sm:inline">Xóa tất cả</span>
                </button>
              )}
              <SaveSettingsButton />
            </div>
          </div>

          {/* Title + Compact Search & Shoot CTA */}
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1">
              <h2 className="font-display text-2xl leading-tight font-extrabold tracking-tight text-[#F1E6D6] sm:text-4xl">
                CHẠM GALLERIES
              </h2>
              <p className="text-xs text-[#D8C4AE]">
                {items.length === 0
                  ? 'Chưa có bộ ảnh nào được lưu trên thiết bị này.'
                  : `${items.length} bộ ảnh đã lưu trên thiết bị này.`}
              </p>
            </div>

            {items.length > 0 && (
              <div className="flex w-full items-center gap-2 sm:w-auto">
                <div className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-full bg-[#F1E6D6]/10 px-3.5 ring-1 ring-[#F1E6D6]/22 focus-within:ring-[#FFC83D] sm:h-9 sm:w-52 sm:flex-none">
                  <Search className="h-3.5 w-3.5 shrink-0 text-[#D8C4AE]" />
                  <input
                    ref={searchInputRef}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Tìm ảnh…"
                    aria-label="Tìm kiếm trong CHẠM GALLERIES"
                    className="w-full min-w-0 bg-transparent text-base text-[#F1E6D6] caret-[#FFC83D] placeholder:text-[#D8C4AE]/70 focus:outline-none sm:text-xs"
                  />
                </div>
                <Link
                  to="/setup"
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-[#FFC83D] px-3.5 text-xs font-bold text-[#3B2218] transition hover:bg-[#FFB703] sm:h-9 sm:px-4"
                >
                  <Camera className="h-3.5 w-3.5" />
                  Chụp mới
                </Link>
              </div>
            )}
          </div>

          {/* Cards Grid (identical cream .silver-panel aesthetic to old History.tsx) */}
          {!loading && items.length === 0 ? (
            <div className="silver-panel flex flex-col items-center gap-3 rounded-2xl p-8 text-center">
              <p className="text-sm font-bold text-[#2B1810]">
                Chưa có bộ ảnh nào được lưu trên thiết bị này.
              </p>
              <Link
                to="/setup"
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#FFC83D] px-4 text-xs font-bold text-[#3B2218] transition hover:bg-[#FFB703]"
              >
                <Camera className="h-3.5 w-3.5" />
                Chụp mới
              </Link>
            </div>
          ) : filteredItems.length === 0 && !loading ? (
            <div className="silver-panel flex flex-col items-center gap-3 rounded-2xl p-8 text-center">
              <p className="text-sm font-bold text-[#2B1810]">
                Không tìm thấy bộ ảnh nào khớp với “{searchQuery}”.
              </p>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="rounded-full bg-[#FAF5ED] px-4 py-2 text-xs font-bold text-[#2B1810] ring-1 ring-[#3B2218]/14 hover:bg-[#FFF4D1]"
              >
                Xóa bộ lọc
              </button>
            </div>
          ) : loading ? null : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
              {filteredItems.map(({ item, index }) => (
                <div
                  key={item.id}
                  className="silver-panel flex min-w-0 flex-col justify-between gap-3 overflow-hidden rounded-2xl p-3.5"
                >
                  <button
                    type="button"
                    aria-label={`Mở bộ ảnh ${item.title}`}
                    onClick={(e) => {
                      openDetailForIndex(index, e.currentTarget.getBoundingClientRect(), 'list')
                    }}
                    className="flex h-64 w-full items-center justify-center overflow-hidden rounded-xl bg-white/50 p-3 ring-1 ring-black/8 transition hover:bg-white/75"
                  >
                    <img
                      src={item.stripUrl}
                      alt={item.title}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-auto max-w-full rounded-[2px] object-contain shadow-[0_8px_20px_rgba(0,0,0,0.2)]"
                    />
                  </button>

                  <div className="space-y-2.5 px-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold text-[#2B1810]">
                          {item.title}
                        </div>
                        <div className="text-[11px] font-medium text-[#63483B]">
                          {item.dateLabel}
                          {item.cellBlobs.length > 0 ? ` · ${item.cellBlobs.length} ảnh nhỏ` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        aria-label="Xóa ảnh này"
                        title="Xóa ảnh này"
                        onClick={() => setDeleteModal({ kind: 'single', item })}
                        className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#FAF5ED] text-[#A62C1E] ring-1 ring-[#3B2218]/12 transition hover:bg-[#A62C1E] hover:text-white"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <PhotoDownloads
                      base={`cham-${item.createdAt}`}
                      stripBlob={item.stripBlob}
                      fullWidth
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* QR Code Dialog */}
      {qrData && (
        <dialog
          ref={qrDialogRef}
          aria-label="Mã QR tải ảnh nhanh"
          onCancel={(e) => {
            e.preventDefault()
            setQrState('idle')
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setQrState('idle')
          }}
          className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-sm overflow-auto rounded-3xl bg-transparent p-0 backdrop:bg-black/70"
        >
          <div className="silver-panel space-y-4 rounded-3xl p-5 text-center text-[#2B1810]">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-left font-display text-base font-bold">
                Quét QR lấy ảnh sang điện thoại
              </h2>
              <button
                type="button"
                aria-label="Đóng mã QR"
                onClick={() => setQrState('idle')}
                className="grid size-9 shrink-0 place-items-center rounded-full bg-[#FAF5ED] ring-1 ring-[#3B2218]/12"
              >
                <X className="size-4" />
              </button>
            </div>
            <img
              src={qrData.qrImage}
              alt="Mã QR tải ảnh"
              className="mx-auto aspect-square w-52 rounded-xl bg-white p-1"
            />
            <p className="text-xs text-[#63483B]">
              Link hết hạn tự động sau 24 giờ{qrData.hasVideo ? ' · Đã kèm video hậu trường' : ''}.
            </p>
            <div className="flex items-center gap-2 rounded-xl bg-[#FAF5ED] p-2.5 ring-1 ring-[#3B2218]/12">
              <p className="min-w-0 flex-1 select-all break-all font-mono text-[11px]">
                {qrData.url}
              </p>
              <CopyTextButton
                value={qrData.url}
                subject="link tải ảnh"
                className="grid size-9 shrink-0 place-items-center rounded-full bg-[#FFC83D] text-[#3B2218]"
              />
            </div>
          </div>
        </dialog>
      )}

      {/* Video Player Dialog */}
      {videoModal && (
        <VideoPreviewDialog
          open={videoOpen}
          title={videoModal.title}
          url={videoModal.url}
          blob={videoModal.blob}
          ext={videoModal.ext}
          filename={videoModal.filename}
          onClose={closeVideoModal}
        />
      )}

      {/* Delete Confirmation Modal */}
      {deleteModal && (
        <dialog
          ref={deleteDialogRef}
          role="alertdialog"
          aria-labelledby="g3d-delete-title"
          aria-describedby="g3d-delete-desc"
          onCancel={(e) => {
            e.preventDefault()
            if (!deleting) setDeleteModal(null)
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget && !deleting) setDeleteModal(null)
          }}
          className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-sm overflow-auto rounded-3xl bg-transparent p-0 backdrop:bg-black/70"
        >
          <div className="silver-panel space-y-5 rounded-3xl p-5 text-center text-[#2B1810] sm:p-6">
            <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-[#A62C1E]/12 text-[#A62C1E]">
              <Trash2 className="size-5" />
            </div>

            <div className="space-y-1.5">
              <h2 id="g3d-delete-title" className="font-display text-lg font-extrabold">
                {deleteModal.kind === 'all' ? 'Xóa tất cả bộ ảnh?' : 'Xóa bộ ảnh này?'}
              </h2>
              <p id="g3d-delete-desc" className="text-xs leading-relaxed text-[#63483B]">
                {deleteModal.kind === 'all'
                  ? `Toàn bộ ${items.length} bộ ảnh đã lưu trên thiết bị sẽ bị xóa vĩnh viễn. Hành động này không thể hoàn tác.`
                  : `Bộ ảnh “${deleteModal.item.title}” sẽ bị xóa khỏi thiết bị. Hành động này không thể hoàn tác.`}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteModal(null)}
                className="rounded-full bg-[#FAF5ED] px-4 py-2.5 text-xs font-bold text-[#2B1810] ring-1 ring-[#3B2218]/15 transition hover:bg-[#EFE2D0] disabled:opacity-55"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="rounded-full bg-[#A62C1E] px-4 py-2.5 text-xs font-bold text-white transition hover:brightness-110 disabled:opacity-55"
              >
                {deleting
                  ? 'Đang xóa…'
                  : deleteModal.kind === 'all'
                    ? 'Xóa tất cả'
                    : 'Xóa bộ ảnh'}
              </button>
            </div>
          </div>
        </dialog>
      )}

      {/* Zoom Modal */}
      {zoomed && (
        <PhotoViewer
          src={zoomed.src}
          title={zoomed.title}
          onClose={() => setZoomed(null)}
          onDownload={() => triggerBlobDownload(zoomed.blob, zoomed.filename)}
        />
      )}
    </div>
  )
}
