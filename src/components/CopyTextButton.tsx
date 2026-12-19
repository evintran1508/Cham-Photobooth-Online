import { Check, Copy } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

export function CopyTextButton({ value, subject, className, labelClassName }: {
  value: string
  subject: 'mã phòng' | 'link mời' | 'link tải ảnh'
  className: string
  labelClassName?: string
}) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'error'>('idle')
  const timer = useRef<number>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const label = status === 'copied' ? `Đã sao chép ${subject}` : `Sao chép ${subject}`
  const copy = async () => {
    window.clearTimeout(timer.current)
    try {
      await navigator.clipboard.writeText(value)
      setStatus('copied')
      timer.current = window.setTimeout(() => setStatus('idle'), 2000)
    } catch {
      setStatus('error')
    }
  }

  return (
    <>
      <button type="button" aria-label={label} title={label} className={className} onClick={copy}>
        {status === 'copied' ? <Check className="size-4 shrink-0" /> : <Copy className="size-4 shrink-0" />}
        {labelClassName && <span className={labelClassName}>{label}</span>}
      </button>
      <span role="status" className={status === 'error' ? 'text-xs font-medium' : 'sr-only'}>
        {status === 'copied' ? label : status === 'error' ? `Hãy chọn ${subject} và sao chép thủ công.` : ''}
      </span>
    </>
  )
}
