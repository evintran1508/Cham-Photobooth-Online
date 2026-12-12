export function CaptureTurnIndicator({ number, owner, light, active, target }: {
  number: number
  owner: 'host' | 'guest' | 'both'
  light?: boolean
  active?: boolean
  target?: boolean
}) {
  const color = owner === 'guest' ? 'text-[#ffd84d]' : 'text-white'
  const border = target ? 'border-[3px] border-dashed' : active ? 'border-[3px]' : 'border-2'

  return (
    <span aria-hidden="true" className={`pointer-events-none absolute inset-0 z-30 rounded-[inherit] border-current ${color} ${border} ${light
      ? 'shadow-[inset_0_0_0_1px_#403637]'
      : ''}`}>
      <span className="absolute top-0.5 left-1 text-xs leading-none font-extrabold tabular-nums [text-shadow:0_0_2px_#1b1415,0_1px_2px_#1b1415]">
        {number}
      </span>
    </span>
  )
}
