import { useEffect, useState } from 'react'
import type { RoomView } from '../shared/protocol'

function formatDuration(milliseconds: number) {
  const seconds = Math.floor(Math.max(0, milliseconds) / 1000)
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor(seconds / 60) % 60
  return `${hours ? `${hours}:` : ''}${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}

function Clock({ timing }: { timing: NonNullable<RoomView['timing']> }) {
  const [receivedAt] = useState(() => performance.now())
  const [tick, setTick] = useState(receivedAt)
  useEffect(() => {
    if (timing.finishedAt !== null) return
    const interval = window.setInterval(() => setTick(performance.now()), 250)
    return () => clearInterval(interval)
  }, [timing.finishedAt])
  const elapsed = timing.elapsedMs + (timing.finishedAt === null ? Math.max(0, tick - receivedAt) : 0)
  return <p className="run-timer">{timing.finishedAt === null ? 'Dive time' : 'Completion time'} <time aria-label={timing.finishedAt === null ? 'Elapsed time' : 'Completion time'}>{formatDuration(elapsed)}</time></p>
}

export function RunTimer({ timing }: { timing: NonNullable<RoomView['timing']> }) {
  return <Clock key={`${timing.startedAt}:${timing.elapsedMs}:${timing.finishedAt}`} timing={timing} />
}
