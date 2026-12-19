import { Camera, Download, Film } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { PhotoDownloads } from '../components/PhotoDownloads'
import { getQrExport, type QrExportData } from '../lib/api'
import { triggerBlobDownload } from '../lib/photoDownload'

export default function DownloadExport() {
  const { id = '' } = useParams()
  const [data, setData] = useState<QrExportData | null>(null)
  const [stripBlob, setStripBlob] = useState<Blob | null>(null)
  const [videoBlob, setVideoBlob] = useState<Blob | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    let alive = true
    getQrExport(id)
      .then(async (rec) => {
        if (!alive) return
        setData(rec)
        const imgRes = await fetch(rec.imageUrl)
        if (!imgRes.ok) throw new Error('Image fetch failed')
        const imgB = await imgRes.blob()
        if (alive) setStripBlob(imgB)

        if (rec.videoUrl) {
          const vidRes = await fetch(rec.videoUrl)
          if (vidRes.ok) {
            const vidB = await vidRes.blob()
            if (alive) setVideoBlob(vidB)
          }
        }
      })
      .catch(() => {
        if (alive) setError(true)
      })
    return () => {
      alive = false
    }
  }, [id])

  if (error) {
    return (
      <section className="silver-panel mx-auto my-8 max-w-md space-y-4 rounded-2xl p-6 text-center">
        <h1 className="font-display text-lg font-bold text-[#2B1810]">
          Link tải ảnh đã hết hạn
        </h1>
        <p className="text-sm text-[#63483B]">
          Mã QR này chỉ có hiệu lực trong 24 giờ. Hãy chụp lại một bộ ảnh mới nhé.
        </p>
        <Link
          to="/"
          className="inline-flex items-center gap-2 rounded-full bg-[#FFC83D] px-6 py-2.5 text-sm font-bold text-[#3B2218]"
        >
          <Camera className="size-4" />
          Chụp bộ ảnh mới
        </Link>
      </section>
    )
  }

  if (!data) {
    return (
      <section className="mx-auto max-w-md space-y-4 py-6">
        <div className="h-9 w-56 animate-pulse rounded-xl bg-white/15" />
        <div className="h-96 animate-pulse rounded-2xl bg-white/15" />
      </section>
    )
  }

  return (
    <section className="mx-auto max-w-lg space-y-6 pb-12">
      <div className="space-y-1 text-center">
        <h1 className="font-display text-2xl font-extrabold text-[#F1E6D6] sm:text-3xl">
          Nhận ảnh của bạn
        </h1>
        <p className="text-xs text-[#D8C4AE]">
          Link có hiệu lực đến{' '}
          {new Date(data.expiresAt).toLocaleString('vi-VN', {
            hour: '2-digit',
            minute: '2-digit',
            day: '2-digit',
            month: '2-digit',
          })}
        </p>
      </div>

      <div className="silver-panel space-y-5 rounded-2xl p-5 text-center">
        <img
          src={data.imageUrl}
          alt="Dải ảnh photobooth"
          className="mx-auto max-h-[60dvh] w-auto rounded-sm shadow-lg"
        />

        {stripBlob && (
          <PhotoDownloads base={`cham-${data.id}`} stripBlob={stripBlob} shareStrip />
        )}

        {data.videoUrl && (
          <div className="space-y-3 border-t border-[#3B2218]/12 pt-4">
            <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-[#2B1810]">
              <Film className="size-4" /> Video hậu trường
            </div>
            <video
              src={data.videoUrl}
              controls
              playsInline
              loop
              className="mx-auto max-h-[50dvh] rounded-xl bg-[#1D100B]"
            />
            {videoBlob && (
              <button
                type="button"
                onClick={() =>
                  triggerBlobDownload(videoBlob, `cham-${data.id}-bts.${data.videoExt || 'mp4'}`)
                }
                className="inline-flex items-center gap-1.5 rounded-full bg-[#3B2218] px-5 py-2.5 text-xs font-bold text-[#F1E6D6] hover:bg-[#4B2C1F]"
              >
                <Download className="size-4" />
                Tải video hậu trường
              </button>
            )}
          </div>
        )}

        <div className="border-t border-[#3B2218]/12 pt-4">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-xs font-bold text-[#3B2218] underline-offset-4 hover:underline"
          >
            <Camera className="size-3.5" />
            Tự chụp bộ ảnh mới trên CHẠM
          </Link>
        </div>
      </div>
    </section>
  )
}
