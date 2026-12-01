import type {
  Direction,
  Explorer,
  NavigationView,
  Role,
  RoomView,
} from '../shared/protocol.ts'
import {
  mazeLayouts,
  coloredPairs,
  stationCells,
  stationNames,
  progressLocks,
} from './maze-layouts.ts'
export interface NavigationState {
  equipment: Explorer
  control: Explorer
  moves: Record<string, Direction>
}
export const cellPoint = (cell: number) => ({
  x: cell % 10,
  y: Math.floor(cell / 10),
})
export const cellName = (cell: number) =>
  String.fromCharCode(65 + (cell % 10)) + (Math.floor(cell / 10) + 1)
const cell = (p: { x: number; y: number }) => p.y * 10 + p.x
const matches = (edge: number[], a: number, b: number) =>
  (edge[0] === a && edge[1] === b) || (edge[0] === b && edge[1] === a)
const other = (role: Role): Role =>
  role === 'equipment' ? 'control' : 'equipment'
export function initialNavigation(): NavigationState {
  return {
    equipment: { ...cellPoint(6), open: false },
    control: { ...cellPoint(4), open: false },
    moves: {},
  }
}
export function sectorForPhase(phase: RoomView['phase']) {
  return phase.startsWith('pressure')
    ? 1
    : phase.startsWith('transmitter')
      ? 2
      : ['hatch', 'evacuating', 'escaped'].includes(phase)
        ? 3
        : 0
}
export function unlockedSector(phase: RoomView['phase']) {
  return phase === 'evacuating' || phase === 'escaped'
    ? 4
    : sectorForPhase(phase) + (phase.endsWith('-complete') ? 1 : 0)
}
export function moveExplorer(
  state: NavigationState,
  role: Role,
  direction: Direction,
  progress: number,
): NavigationState {
  const delta = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[
    direction
  ]
  if (!delta) throw new Error('Invalid movement direction.')
  const p = state[role],
    x = p.x + delta[0],
    y = p.y + delta[1],
    from = cell(p),
    to = y * 10 + x
  if (
    x < 0 ||
    x >= 10 ||
    y < 0 ||
    y >= 10 ||
    !mazeLayouts[role].passages.some((edge) => matches(edge, from, to))
  )
    throw new Error('A maze wall blocks that route.')
  const lock = progressLocks[role].find((edge) => matches(edge, from, to))
  if (lock && progress < lock[2])
    throw new Error(
      [
        '',
        'Restore power',
        'Drain the airlock',
        'Contact rescue',
        'Release the hatch',
      ][lock[2]] + ' to unlock this passage.',
    )
  const gate = coloredPairs.find(
    (g) => g.role === role && matches(g.edge, from, to),
  )
  if (gate && cell(state[other(role)]) !== gate.plate)
    throw new Error(
      `${gate.color} gate closed. Ask your partner to hold the ${gate.color.toLowerCase()} pressure plate.`,
    )
  return { ...state, [role]: { x, y, open: false } }
}
export function openConsole(
  state: NavigationState,
  role: Role,
  sector: number,
): NavigationState {
  if (cell(state[role]) !== stationCells[role][sector])
    throw new Error(
      'Stand on your current objective station before opening the panel.',
    )
  return { ...state, [role]: { ...state[role], open: true } }
}
export function bothAtExit(state: NavigationState) {
  return cell(state.equipment) === 97 && cell(state.control) === 97
}
export function navigationView(
  state: NavigationState,
  role: Role,
  sector: number,
  progress = sector,
  lightsOn = progress > 0,
): NavigationView {
  const partner = other(role),
    ownCell = cell(state[role]),
    partnerCell = cell(state[partner])
  const stations = stationCells[role].map((n, index) => ({
    ...cellPoint(n),
    name: stationNames[role][index],
    system: index + 1,
  }))
  return {
    role,
    lightsOn,
    position: { ...state[role] },
    sector,
    progress,
    layout: { width: 10, height: 10 },
    passages: mazeLayouts[role].passages.map((e) => [...e] as [number, number]),
    walls: mazeLayouts[role].walls.map((w) => w.map((p) => [...p])),
    gates: coloredPairs
      .filter((g) => g.role === role)
      .map((g) => {
        const requiredSystem =
          progressLocks[role].find((lock) => matches(lock, ...g.edge))?.[2] ?? 0
        return {
          id: g.id,
          color: g.color,
          edge: g.edge.map(cellPoint) as [
            ReturnType<typeof cellPoint>,
            ReturnType<typeof cellPoint>,
          ],
          open: partnerCell === g.plate && progress >= requiredSystem,
          requiredSystem,
        }
      }),
    plates: coloredPairs
      .filter((g) => g.role === partner)
      .map((g) => ({
        id: g.id,
        color: g.color,
        position: cellPoint(g.plate),
        held: ownCell === g.plate,
        partnerGate: g.edge.map(cellName) as [string, string],
      })),
    locks: progressLocks[role].map(([a, b, requiredSystem]) => ({
      edge: [cellPoint(a), cellPoint(b)],
      requiredSystem,
      open: progress >= requiredSystem,
    })),
    stations,
    target:
      progress === 4
        ? { ...cellPoint(97), name: 'Exit', system: 4 }
        : stations[sector],
    exit: cellPoint(97),
    evacuating: progress === 4,
    atExit: ownCell === 97,
    partnerAtExit: partnerCell === 97,
  }
}
