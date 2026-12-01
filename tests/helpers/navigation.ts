import type {
  Direction,
  NavigationView,
  MapPoint,
} from '../../shared/protocol.ts'
const cell = (p: MapPoint) => p.y * 10 + p.x
const same = (a: number, b: number, e: MapPoint[]) =>
  (cell(e[0]) === a && cell(e[1]) === b) ||
  (cell(e[0]) === b && cell(e[1]) === a)
export function routeToConsole(
  view: NavigationView,
  destination: MapPoint = view.target,
): Direction[] {
  const origin = cell(view.position),
    goal = cell(destination),
    queue: [number, Direction[]][] = [[origin, []]],
    seen = new Set([origin])
  for (let i = 0; i < queue.length; i++) {
    const [at, path] = queue[i]
    if (at === goal) return path
    for (const edge of view.passages) {
      if (!edge.includes(at)) continue
      const next = edge[0] === at ? edge[1] : edge[0]
      if (
        seen.has(next) ||
        view.gates.some((g) => !g.open && same(at, next, g.edge)) ||
        view.locks.some((g) => !g.open && same(at, next, g.edge))
      )
        continue
      const direction: Direction =
        next - at === 1
          ? 'right'
          : next - at === -1
            ? 'left'
            : next > at
              ? 'down'
              : 'up'
      seen.add(next)
      queue.push([next, [...path, direction]])
    }
  }
  throw new Error('No currently open route to destination')
}
// Independent coordinates from the approved two-maze handoff proposal.
export const stationHandoffs: ['equipment' | 'control', number][][] = [
  [
    ['control', 2],
    ['equipment', 22],
    ['control', 25],
    ['equipment', 25],
  ],
  [
    ['control', 7],
    ['equipment', 63],
    ['control', 37],
    ['equipment', 54],
  ],
  [
    ['control', 91],
    ['equipment', 57],
    ['control', 67],
    ['equipment', 47],
  ],
  [
    ['control', 74],
    ['equipment', 98],
    ['control', 87],
    ['equipment', 88],
  ],
]
