import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import {
  initialNavigation,
  moveExplorer,
  navigationView,
  openConsole,
} from '../server/navigation.ts'
import {
  mazeLayouts,
  coloredPairs,
  stationCells,
} from '../server/maze-layouts.ts'
import type { Direction, Role } from '../shared/protocol.ts'
const point = (cell: number) => ({
  x: cell % 10,
  y: Math.floor(cell / 10),
  open: false,
})
const direction = (a: number, b: number): Direction =>
  b - a === 1 ? 'right' : b - a === -1 ? 'left' : b > a ? 'down' : 'up'

test('approved source SVG walls and station placements are preserved exactly', () => {
  assert.equal(coloredPairs.find((pair) => pair.id === 'red')!.plate, 22)
  assert.equal(coloredPairs.find((pair) => pair.id === 'purple')!.plate, 91)
  assert.deepEqual(stationCells, {
    equipment: [25, 54, 47, 88],
    control: [25, 37, 67, 87],
  })
  assert.deepEqual(initialNavigation().equipment, point(6))
  assert.deepEqual(initialNavigation().control, point(4))
  for (const role of ['equipment', 'control'] as const) {
    const svg = readFileSync(
      new URL(`../server/mazes/${role}.svg`, import.meta.url),
      'utf8',
    )
    const segments = [
      ...svg.matchAll(/M([\d.]+) ([\d.]+)L([\d.]+) ([\d.]+)/g),
    ].map((m) =>
      [
        [Number(m[1]) / 24, Number(m[2]) / 24],
        [Number(m[3]) / 24, Number(m[4]) / 24],
      ].sort((a, b) => a[0] - b[0] || a[1] - b[1]),
    )
    const normalize = (walls: number[][][]) =>
      [...new Set(walls.map((w) => JSON.stringify(w)))].sort()
    assert.deepEqual(normalize(mazeLayouts[role].walls), normalize(segments))
    assert.equal(mazeLayouts[role].passages.length, 99)
  }
})
test('every colored gate closes immediately on release, including after crossing', () => {
  for (const pair of coloredPairs) {
    const role = pair.role,
      partner: Role = role === 'equipment' ? 'control' : 'equipment'
    const held = {
      ...initialNavigation(),
      [role]: point(pair.edge[0]),
      [partner]: point(pair.plate),
    }
    const crossed = moveExplorer(held, role, direction(...pair.edge), 4)
    const neighbor = mazeLayouts[partner].passages.find(
      ([a, b]) => a === pair.plate || b === pair.plate,
    )!
    const next = neighbor.find((n) => n !== pair.plate)!
    const released = moveExplorer(
      crossed,
      partner,
      direction(pair.plate, next),
      4,
    )
    assert.equal(
      navigationView(released, role, 3, 4).gates.find((g) => g.id === pair.id)!
        .open,
      false,
    )
    assert.throws(
      () =>
        moveExplorer(released, role, direction(pair.edge[1], pair.edge[0]), 4),
      /plate/,
    )
    assert.equal('cleared' in released, false)
  }
  assert.throws(
    () => openConsole(initialNavigation(), 'equipment', 0),
    /station/,
  )
})
test('all reachable two-player states can finish the approved four-stage route without latching', () => {
  const encode = (phase: number, a: number, b: number) =>
    phase * 10000 + a * 100 + b
  const decode = (key: number) => [
    Math.floor(key / 10000),
    Math.floor(key / 100) % 100,
    key % 100,
  ]
  const start = encode(0, 6, 4),
    goal = encode(4, 97, 97),
    queue = [start],
    seen = new Set([start]),
    reverse = new Map<number, number[]>()
  const links = (role: Role, cell: number) =>
    mazeLayouts[role].passages
      .filter((e) => e.includes(cell))
      .map((e) => (e[0] === cell ? e[1] : e[0]))
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const key = queue[cursor],
      [phase, a, b] = decode(key)
    const state = {
      ...initialNavigation(),
      equipment: point(a),
      control: point(b),
    }
    const nextKeys: number[] = []
    for (const role of ['equipment', 'control'] as const)
      for (const next of links(role, role === 'equipment' ? a : b)) {
        try {
          moveExplorer(
            state,
            role,
            direction(role === 'equipment' ? a : b, next),
            phase,
          )
          nextKeys.push(
            encode(
              phase,
              role === 'equipment' ? next : a,
              role === 'control' ? next : b,
            ),
          )
        } catch {}
      }
    if (
      phase < 4 &&
      a === stationCells.equipment[phase] &&
      b === stationCells.control[phase]
    )
      nextKeys.push(encode(phase + 1, a, b))
    for (const next of nextKeys) {
      if (!reverse.has(next)) reverse.set(next, [])
      reverse.get(next)!.push(key)
      if (!seen.has(next)) {
        seen.add(next)
        queue.push(next)
      }
    }
  }
  assert.ok(seen.has(goal))
  const finishable = new Set([goal]),
    back = [goal]
  for (let i = 0; i < back.length; i++)
    for (const previous of reverse.get(back[i]) ?? [])
      if (!finishable.has(previous)) {
        finishable.add(previous)
        back.push(previous)
      }
  assert.ok(seen.size > 0)
  assert.equal(finishable.size, seen.size)
})
