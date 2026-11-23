import { randomInt } from 'node:crypto'
import { valves } from '../shared/protocol.ts'
import type {
  PressureAction,
  PressureState,
  PressureView,
  Role,
  ValveId,
  ValvePosition,
} from '../shared/protocol.ts'

type Settings = Record<ValveId, ValvePosition>
type Triple = [number, number, number]
const effects: Record<ValveId, Triple> = {
  intake: [-8, 6, 0],
  bypass: [0, -7, 5],
  return: [6, 0, -8],
  vent: [-5, 0, -4],
  crossfeed: [0, 4, 6],
  reserve: [5, -4, 0],
}
const targets: Triple[] = [
  [50, 50, 50],
  [52, 57, 54],
]
const tolerances = [3, 2]
const configurations = [
  {
    start: [0, 2, 0, 1, 0, 2],
    inner: [1, 0, 2, 0, 2, 1],
    outer: [2, 1, 0, 2, 0, 1],
  },
  {
    start: [2, 0, 1, 0, 2, 0],
    inner: [0, 2, 1, 2, 0, 1],
    outer: [1, 0, 2, 1, 2, 0],
  },
  {
    start: [1, 0, 2, 0, 1, 2],
    inner: [2, 1, 0, 1, 2, 0],
    outer: [0, 2, 1, 2, 0, 2],
  },
  {
    start: [0, 1, 0, 2, 2, 1],
    inner: [2, 0, 1, 0, 1, 2],
    outer: [1, 2, 0, 2, 2, 0],
  },
  {
    start: [2, 1, 0, 1, 0, 2],
    inner: [0, 2, 2, 0, 1, 1],
    outer: [2, 0, 1, 2, 0, 2],
  },
  {
    start: [1, 2, 0, 2, 0, 1],
    inner: [2, 0, 1, 1, 2, 0],
    outer: [0, 1, 2, 0, 1, 2],
  },
]

function settings(values: number[]): Settings {
  return Object.fromEntries(
    valves.map((valve, index) => [valve.id, values[index]]),
  ) as Settings
}

export function nextPressureConfiguration(previous: number) {
  if (previous < 0) return randomInt(configurations.length)
  return (
    (previous + 1 + randomInt(configurations.length - 1)) %
    configurations.length
  )
}

export function initialPressure(configuration = 0): PressureState {
  if (!Number.isInteger(configuration) || !configurations[configuration])
    throw new Error('Invalid pressure configuration.')
  const initial = settings(configurations[configuration].start)
  return {
    status: 'active',
    stage: 0,
    configuration,
    valves: initial,
    checkpoint: { ...initial },
    version: 0,
  }
}

export function pressureReadings(state: PressureState): Triple {
  const configuration = configurations[state.configuration]
  const reference = settings(
    state.stage === 0 ? configuration.inner : configuration.outer,
  )
  const readings: Triple = [...targets[state.stage]]
  for (const valve of valves) {
    const difference = state.valves[valve.id] - reference[valve.id]
    for (let chamber = 0; chamber < 3; chamber++)
      readings[chamber] += difference * effects[valve.id][chamber]
  }
  return readings
}

export function applyPressureAction(
  state: PressureState,
  action: PressureAction,
): PressureState {
  if (state.status === 'drained')
    throw new Error('The airlock is already drained.')
  if (action.type === 'reset')
    return {
      ...state,
      valves: { ...state.checkpoint },
      version: state.version + 1,
    }
  if (action.type === 'pump') {
    const safe = pressureReadings(state).every(
      (reading, index) =>
        Math.abs(reading - targets[state.stage][index]) <=
        tolerances[state.stage],
    )
    if (!safe)
      throw new Error(
        'Pump interlock engaged. Ask your partner to confirm all three chambers are in their safe ranges.',
      )
    if (state.stage === 0)
      return {
        ...state,
        stage: 1,
        checkpoint: { ...state.valves },
        version: state.version + 1,
      }
    return { ...state, status: 'drained', version: state.version + 1 }
  }
  return {
    ...state,
    valves: { ...state.valves, [action.valve]: action.position },
    version: state.version + 1,
  }
}

export function pressureView(state: PressureState, role: Role): PressureView {
  const publicState = {
    status: state.status,
    stage: state.stage,
    version: state.version,
  }
  if (role === 'control')
    return { ...publicState, role, valves: { ...state.valves } }
  return {
    ...publicState,
    role,
    readings: pressureReadings(state),
    safeRanges: targets[state.stage].map((target) => [
      target - tolerances[state.stage],
      target + tolerances[state.stage],
    ]),
    diagram: valves.map((valve) => ({
      valve: valve.id,
      effects: [...effects[valve.id]],
    })),
  }
}

export function completedPressure(configuration = 0): PressureState {
  let state = initialPressure(configuration)
  for (const values of [
    configurations[configuration].inner,
    configurations[configuration].outer,
  ]) {
    for (const [index, valve] of valves.entries())
      state = applyPressureAction(state, {
        type: 'valve',
        valve: valve.id,
        position: values[index] as ValvePosition,
      })
    state = applyPressureAction(state, { type: 'pump' })
  }
  return state
}
