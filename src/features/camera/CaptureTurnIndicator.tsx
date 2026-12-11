export function CaptureTurnIndicator({ number, mine, light, active, target }: {
  number: number
  mine: boolean
  light?: boolean
  active?: boolean
  target?: boolean
}) {
  const color = light
    ? mine ? 'text-[#9e1a22]' : 'text-[#895700]'
    : mine ? 'text-[#ff9da6]' : 'text-[#ffd84d]'
  const border = target ? 'border-[3px] border-dashed' : active ? 'border-[3px]' : 'border-2'

  return (
    <span aria-hidden="true" className={`pointer-events-none absolute inset-0 z-30 rounded-[inherit] border-current ${color} ${border}`}>
      <span className={`absolute top-0.5 left-1 text-xs leading-none font-extrabold tabular-nums ${light
        ? '[text-shadow:0_0_2px_white,0_0_2px_white]'
        : '[text-shadow:0_1px_2px_#281517]'}`}>
        {number}
      </span>
    </span>
  )
}
