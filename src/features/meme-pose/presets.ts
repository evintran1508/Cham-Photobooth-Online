export interface MemePreset {
  id: string
  url: string
}

export const MEME_PRESETS: MemePreset[] = [
  { id: 'pose-01', url: '/memes/pose-01.jpg' },
  { id: 'pose-02', url: '/memes/pose-02.jpg' },
  { id: 'pose-03', url: '/memes/pose-03.jpg' },
  { id: 'pose-04', url: '/memes/pose-04.jpg' },
  { id: 'pose-05', url: '/memes/pose-05.jpg' },
  { id: 'pose-06', url: '/memes/pose-06.jpg' },
  { id: 'pose-07', url: '/memes/pose-07.jpg' },
  { id: 'pose-08', url: '/memes/pose-08.jpg' },
  { id: 'pose-09', url: '/memes/pose-09.jpg' },
  { id: 'pose-10', url: '/memes/pose-10.jpg' },
  { id: 'pose-11', url: '/memes/pose-11.jpg' },
  { id: 'pose-12', url: '/memes/pose-12.jpg' },
  { id: 'pose-13', url: '/memes/pose-13.jpg' },
  { id: 'pose-14', url: '/memes/pose-14.jpg' },
  { id: 'pose-15', url: '/memes/pose-15.jpg' },
  { id: 'pose-16', url: '/memes/pose-16.jpg' },
  { id: 'pose-17', url: '/memes/pose-17.jpg' },
  { id: 'pose-18', url: '/memes/pose-18.jpg' },
  { id: 'pose-19', url: '/memes/pose-19.jpg' },
  { id: 'pose-20', url: '/memes/pose-20.jpg' },
  { id: 'pose-21', url: '/memes/pose-21.jpg' },
  { id: 'pose-22', url: '/memes/pose-22.jpg' },
  { id: 'pose-23', url: '/memes/pose-23.jpg' },
  { id: 'pose-24', url: '/memes/pose-24.jpg' },
  { id: 'pose-25', url: '/memes/pose-25.jpg' },
  { id: 'pose-26', url: '/memes/pose-26.jpg' },
  { id: 'pose-27', url: '/memes/pose-27.jpg' },
  { id: 'pose-28', url: '/memes/pose-28.jpg' },
  { id: 'pose-29', url: '/memes/pose-29.jpg' },
  { id: 'pose-30', url: '/memes/pose-30.jpg' },
  { id: 'pose-31', url: '/memes/pose-31.jpg' },
  { id: 'pose-32', url: '/memes/pose-32.jpg' },
  { id: 'pose-33', url: '/memes/pose-33.jpg' },
  { id: 'pose-34', url: '/memes/pose-34.jpg' },
  { id: 'pose-35', url: '/memes/pose-35.jpg' },
  { id: 'pose-36', url: '/memes/pose-36.jpg' },
]

export const SOLO_IDS = [
  'pose-12',
  'pose-13',
  'pose-14',
  'pose-18',
  'pose-19',
  'pose-25',
  'pose-26',
  'pose-27',
  'pose-28',
  'pose-29',
  'pose-30',
  'pose-31',
  'pose-32',
  'pose-33',
  'pose-34',
  'pose-35',
  'pose-36',
]
export const COUPLE_IDS = MEME_PRESETS.map((pose) => pose.id).filter((id) => !SOLO_IDS.includes(id))

export interface PosePack {
  id: string
  label: string
  ids: string[]
}

export const POSE_PACKS: PosePack[] = [
  { id: 'all', label: 'Tất cả', ids: MEME_PRESETS.map((p) => p.id) },
  {
    id: 'couple-fun',
    label: 'Cặp đôi lầy lội',
    ids: COUPLE_IDS.slice(0, 10),
  },
  {
    id: 'y2k-bold',
    label: 'Tự tin Y2K',
    ids: ['pose-12', 'pose-13', 'pose-14', 'pose-18', 'pose-19', 'pose-25', 'pose-26', 'pose-27', 'pose-28'],
  },
  {
    id: 'cute',
    label: 'Dễ thương',
    ids: ['pose-29', 'pose-30', 'pose-31', 'pose-32', 'pose-33', 'pose-34', 'pose-35', 'pose-36', ...COUPLE_IDS.slice(10)],
  },
]

// One image shared by two cells is a couple pose. Two images are individual poses.
export interface PoseRound {
  cells: number[]
  images: string[]
}

export function shuffled(ids: string[]) {
  const deck = [...ids]
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }
  return deck
}

export function buildPoseRounds(total: number, first?: number[]): PoseRound[] {
  const cells = Array.from({ length: total }, (_, i) => i)
  const solo = shuffled(SOLO_IDS)
  if (!first) return cells.map((i) => ({ cells: [i], images: [solo[i % solo.length]] }))
  const left = cells.filter((i) => first.includes(i))
  const right = cells.filter((i) => !first.includes(i))
  const couples = shuffled(COUPLE_IDS)
  return Array.from({ length: Math.max(left.length, right.length) }, (_, i) => {
    const pair = [left[i], right[i]].filter((cell) => cell !== undefined)
    return {
      cells: pair,
      images: [pair.length === 2 ? couples[i % couples.length] : solo[i % solo.length]],
    }
  })
}

export function poseImage(id: string) {
  return id.startsWith('data:image/jpeg;base64,') ? id : MEME_PRESETS.find((p) => p.id === id)?.url
}
