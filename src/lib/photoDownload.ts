export function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  try {
    link.click()
  } finally {
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 4000)
  }
}

export function isIosInAppWebView(ua?: string): boolean {
  const agent = ua ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '')
  if (!/iPhone|iPad|iPod/i.test(agent)) return false
  if (
    /(FBAN|FBAV|Instagram|Line\/|Zalo|TikTok|BytedanceWebview|Musical_ly|MicroMessenger|Twitter|Snapchat|KAKAOTALK)/i.test(
      agent,
    )
  ) {
    return true
  }
  const hasWebKit = /AppleWebKit/i.test(agent)
  const hasSafari = /Safari\//i.test(agent)
  const isAltBrowser = /(CriOS|FxiOS|EdgiOS|OPiOS)/i.test(agent)
  return hasWebKit && !hasSafari && !isAltBrowser
}

export function supportsClipboardImageWrite(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.clipboard?.write === 'function' &&
    typeof ClipboardItem !== 'undefined'
  )
}

export async function copyPngBlobToClipboard(blob: Blob): Promise<void> {
  if (!supportsClipboardImageWrite()) {
    throw new Error('CLIPBOARD_UNSUPPORTED')
  }
  let item: ClipboardItem
  try {
    item = new ClipboardItem({ 'image/png': Promise.resolve(blob) })
  } catch {
    item = new ClipboardItem({ 'image/png': blob })
  }
  await navigator.clipboard.write([item])
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result)
      else reject(new Error('Failed to read blob as data URL'))
    }
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read blob'))
    reader.readAsDataURL(blob)
  })
}
