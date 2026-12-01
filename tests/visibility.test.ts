import assert from 'node:assert/strict'
import { test } from 'node:test'
import { visibilityPolygon } from '../shared/visibility.ts'
import type { NavigationView } from '../shared/protocol.ts'
const pointVisible = (
  polygon: { x: number; y: number }[],
  x: number,
  y: number,
) => {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i],
      b = polygon[j]
    if (
      a.y > y !== b.y > y &&
      x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x
    )
      inside = !inside
  }
  return inside
}
const scene = (
  walls: number[][][] = [],
  gates: NavigationView['gates'] = [],
  locks: NavigationView['locks'] = [],
) => ({ position: { x: 1, y: 1, open: false }, walls, gates, locks })
test('a smaller light shows nearby corridor space but cannot see through walls', () => {
  const polygon = visibilityPolygon(
    scene([
      [
        [2, 0],
        [2, 4],
      ],
    ]),
  )
  assert.ok(pointVisible(polygon, 1.5, 2.5))
  assert.equal(pointVisible(polygon, 2.5, 1.5), false)
  assert.equal(pointVisible(polygon, 1.5, 3.5), false)
  for (const p of polygon)
    assert.ok(Math.hypot(p.x - 1.5, p.y - 1.5) <= 1.750001)
})
test('closed gates and progression seals block sight; open ones reveal the corridor', () => {
  const gate = {
    id: 'blue',
    color: 'Blue',
    edge: [
      { x: 1, y: 1 },
      { x: 2, y: 1 },
    ] as [{ x: number; y: number }, { x: number; y: number }],
    open: false,
    requiredSystem: 0,
  }
  assert.equal(
    pointVisible(visibilityPolygon(scene([], [gate])), 2.5, 1.5),
    false,
  )
  assert.ok(
    pointVisible(
      visibilityPolygon(scene([], [{ ...gate, open: true }])),
      2.5,
      1.5,
    ),
  )
  const lock = { edge: gate.edge, requiredSystem: 1, open: false }
  assert.equal(
    pointVisible(visibilityPolygon(scene([], [], [lock])), 2.5, 1.5),
    false,
  )
  assert.ok(
    pointVisible(
      visibilityPolygon(scene([], [], [{ ...lock, open: true }])),
      2.5,
      1.5,
    ),
  )
})
test('light does not bend around a corridor corner', () => {
  const polygon = visibilityPolygon(
    scene([
      [
        [2, 1],
        [2, 3],
      ],
      [
        [1, 2],
        [2, 2],
      ],
    ]),
  )
  assert.equal(pointVisible(polygon, 2.3, 2.3), false)
  assert.ok(pointVisible(polygon, 1.5, 0.75))
})
