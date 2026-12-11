import { useEffect, useState } from 'react'
import { loadStripBrand } from './stripCaption'

export function useStripBrand() {
  const [images, setImages] = useState<HTMLImageElement[]>()
  useEffect(() => {
    let active = true
    loadStripBrand().then((loaded) => {
      if (active) setImages(loaded)
    }).catch(() => {})
    return () => { active = false }
  }, [])
  return images
}
