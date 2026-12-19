import { Line } from 'react-konva'
import type { DoodleStroke } from '../../lib/doodle'

export function KonvaDoodleLayer({
  strokes,
  activeStroke,
}: {
  strokes: DoodleStroke[]
  activeStroke: DoodleStroke | null
}) {
  return (
    <>
      {strokes.map((s) => (
        <Line
          key={s.id}
          points={s.points}
          stroke={s.color}
          strokeWidth={s.width}
          tension={0.4}
          lineCap="round"
          lineJoin="round"
          listening={false}
        />
      ))}
      {activeStroke && (
        <Line
          points={activeStroke.points}
          stroke={activeStroke.color}
          strokeWidth={activeStroke.width}
          tension={0.4}
          lineCap="round"
          lineJoin="round"
          listening={false}
        />
      )}
    </>
  )
}
