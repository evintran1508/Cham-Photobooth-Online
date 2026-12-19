import type { SessionData } from './api'
import { cellCount, getLayout } from './layouts'
import { useBooth } from '../store'

/** Load a finished Relay session into the store and open the editor. */
export function openEditor(s: SessionData, nav: (to: string) => void) {
  const l = getLayout(s.layoutId)
  const total = cellCount(l)
  const store = useBooth.getState()
  useBooth.setState({
    layoutId: s.layoutId,
    frameId: s.frameId || 'solid-white',
    filterId: s.filterId || 'none',
  })
  store.setMode('relay')
  store.setMotionClips({})
  store.setPhotos(Array.from({ length: total }, (_, i) => s.cells[i]))
  nav('/edit')
}
