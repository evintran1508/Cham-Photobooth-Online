export async function createPhotoArchive(files: File[]): Promise<Blob> {
  const { zipSync } = await import('fflate')
  const entries = await Promise.all(files.map(async (file) => [
    file.name,
    new Uint8Array(await file.arrayBuffer()),
  ] as const))
  const zip = zipSync(Object.fromEntries(entries), { level: 0 })
  return new Blob([zip as Uint8Array<ArrayBuffer>], { type: 'application/zip' })
}
