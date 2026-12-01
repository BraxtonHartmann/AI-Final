import type { MapPoint, NavigationView } from './protocol.ts'
export const VISIBILITY_RADIUS = 1.75
type Scene = Pick<NavigationView, 'position' | 'walls' | 'gates' | 'locks'>
const cross = (ax: number, ay: number, bx: number, by: number) =>
  ax * by - ay * bx
function barrier(edge: [MapPoint, MapPoint]): number[][] {
  const [a, b] = edge
  return a.x === b.x
    ? [
        [a.x, (a.y + b.y + 1) / 2],
        [a.x + 1, (a.y + b.y + 1) / 2],
      ]
    : [
        [(a.x + b.x + 1) / 2, a.y],
        [(a.x + b.x + 1) / 2, a.y + 1],
      ]
}
// Cast in existing maze coordinates. No exploration history or separate visibility map.
export function visibilityPolygon(
  scene: Scene,
  radius = VISIBILITY_RADIUS,
): MapPoint[] {
  const origin = { x: scene.position.x + 0.5, y: scene.position.y + 0.5 }
  const segments = [
    ...scene.walls,
    ...scene.gates.filter((g) => !g.open).map((g) => barrier(g.edge)),
    ...scene.locks.filter((g) => !g.open).map((g) => barrier(g.edge)),
  ].filter(
    ([a, b]) =>
      Math.min(a[0], b[0]) <= origin.x + radius &&
      Math.max(a[0], b[0]) >= origin.x - radius &&
      Math.min(a[1], b[1]) <= origin.y + radius &&
      Math.max(a[1], b[1]) >= origin.y - radius,
  )
  const angles = Array.from({ length: 128 }, (_, i) => (i * Math.PI * 2) / 128)
  for (const segment of segments)
    for (const [x, y] of segment) {
      const a = Math.atan2(y - origin.y, x - origin.x)
      angles.push(a - 0.00001, a, a + 0.00001)
    }
  angles.forEach((angle, i) => {
    angles[i] = (angle + Math.PI * 2) % (Math.PI * 2)
  })
  angles.sort((a, b) => a - b)
  return angles.map((angle) => {
    const dx = Math.cos(angle),
      dy = Math.sin(angle)
    let distance = radius
    for (const [a, b] of segments) {
      const sx = b[0] - a[0],
        sy = b[1] - a[1],
        den = cross(dx, dy, sx, sy)
      if (Math.abs(den) < 1e-10) continue
      const qx = a[0] - origin.x,
        qy = a[1] - origin.y,
        t = cross(qx, qy, sx, sy) / den,
        u = cross(qx, qy, dx, dy) / den
      if (t >= 0 && u >= 0 && u <= 1 && t < distance) distance = t
    }
    return { x: origin.x + dx * distance, y: origin.y + dy * distance }
  })
}
