import type { Lobby } from '../../server/lobby.ts'
import type { PressureAction, ValveId } from '../../shared/protocol.ts'

// Independently specified solution for the fixed configuration used by rule fixtures.
const ids: ValveId[] = [
  'intake',
  'bypass',
  'return',
  'vent',
  'crossfeed',
  'reserve',
]
export const pressureProcedure: PressureAction[] = [
  ...ids.map((valve, index) => ({
    type: 'valve' as const,
    valve,
    position: ([1, 0, 2, 0, 2, 1] as const)[index],
  })),
  { type: 'pump' },
  ...ids.map((valve, index) => ({
    type: 'valve' as const,
    valve,
    position: ([2, 1, 0, 2, 0, 1] as const)[index],
  })),
  { type: 'pump' },
]
export function drainAirlock(lobby: Lobby, socketId = 'control') {
  for (const [version, action] of pressureProcedure.entries())
    lobby.pressure(socketId, action, `pressure-${version}`, version)
}
