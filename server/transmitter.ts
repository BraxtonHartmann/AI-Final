import { randomInt } from 'node:crypto'
import type {
  TransmitterAction,
  TransmitterState,
  TransmitterView,
  RadioSettings,
  Role,
} from '../shared/protocol.ts'

const symbols = ['△', '○', '◇', '□', '≈', '✳', '⊥', '⊕', '☾', '⌁']
const relays = [
  {
    service: 'KESTREL',
    settings: { frequencyKHz: 5370, bearing: 'west' as const, code: '' },
  },
  {
    service: 'ORION',
    settings: { frequencyKHz: 6240, bearing: 'east' as const, code: '' },
  },
  {
    service: 'LANTERN',
    settings: { frequencyKHz: 4580, bearing: 'south' as const, code: '' },
  },
  {
    service: 'MANTA',
    settings: { frequencyKHz: 7130, bearing: 'north' as const, code: '' },
  },
  {
    service: 'PETREL',
    settings: { frequencyKHz: 5860, bearing: 'south' as const, code: '' },
  },
  {
    service: 'ATLAS',
    settings: { frequencyKHz: 6620, bearing: 'west' as const, code: '' },
  },
]
const packets = [
  [2, 7, 0, 5],
  [8, 1, 6, 3],
  [4, 9, 2, 7],
  [6, 0, 8, 1],
  [3, 5, 9, 4],
  [7, 2, 5, 0],
]
const orders = [
  [2, 0, 3, 1],
  [1, 3, 0, 2],
  [3, 2, 1, 0],
]
export function nextTransmitterConfiguration(previous: number): number {
  return previous < 0 ? randomInt(6) : (previous + 1 + randomInt(5)) % 6
}
function material(state: TransmitterState) {
  const index = state.configuration
  const legend = symbols.map((symbol, position) => ({
    symbol,
    digit: (position + index * 3) % 10,
  }))
  const message = packets[(index + (state.stage === 2 ? 3 : 0)) % 6].map(
    (position) => symbols[position],
  )
  const order = state.stage === 2 ? orders[index % 3] : [0, 1, 2, 3]
  const shift = state.stage === 2 ? (index % 3) + 1 : 0
  return { legend, message, order, shift }
}
export function initialTransmitter(configuration = 0): TransmitterState {
  if (
    !Number.isInteger(configuration) ||
    configuration < 0 ||
    configuration > 5
  )
    throw new Error('Invalid relay configuration.')
  const settings: RadioSettings = {
    frequencyKHz: 4000,
    bearing: 'north',
    code: '',
  }
  return {
    status: 'active',
    stage: 0,
    configuration,
    settings,
    checkpoint: { ...settings },
    version: 0,
  }
}
export function applyTransmitterAction(
  state: TransmitterState,
  action: TransmitterAction,
): TransmitterState {
  if (state.status === 'sent')
    throw new Error('Rescue has already acknowledged the signal.')
  const version = state.version + 1
  if (action.type === 'reset')
    return {
      ...state,
      status: 'active',
      settings: { ...state.checkpoint },
      version,
    }
  if (action.type === 'tune')
    return {
      ...state,
      status: 'active',
      settings: { ...action.settings },
      version,
    }
  const relay = relays[state.configuration].settings
  const { legend, message, order, shift } = material(state)
  const code = order
    .map(
      (position) =>
        (legend.find((entry) => entry.symbol === message[position])!.digit +
          shift) %
        10,
    )
    .join('')
  const correct =
    state.settings.frequencyKHz === relay.frequencyKHz &&
    state.settings.bearing === relay.bearing &&
    (state.stage === 0 || state.settings.code === code)
  if (!correct) return { ...state, status: 'unanswered', version }
  if (state.stage === 2) return { ...state, status: 'sent', version }
  const settings = { ...state.settings, code: '' }
  return {
    ...state,
    status: 'active',
    stage: state.stage === 0 ? 1 : 2,
    settings,
    checkpoint: { ...settings },
    version,
  }
}
export function transmitterView(
  state: TransmitterState,
  role: Role,
): TransmitterView {
  const shared = {
    status: state.status,
    stage: state.stage,
    version: state.version,
  }
  const { legend, message, order, shift } = material(state)
  if (role === 'equipment')
    return {
      ...shared,
      role,
      settings: { ...state.settings },
      beacon: relays[state.configuration].service,
      message: state.stage === 0 ? [] : message,
    }
  return {
    ...shared,
    role,
    chart: relays.map((row) => ({ ...row, settings: { ...row.settings } })),
    legend,
    order,
    shift,
  }
}
export function completedTransmitter(configuration = 0): TransmitterState {
  let state = initialTransmitter(configuration)
  for (let stage = 0; stage < 3; stage++) {
    const { legend, message, order, shift } = material(state)
    const code =
      stage === 0
        ? ''
        : order
            .map(
              (position) =>
                (legend.find((entry) => entry.symbol === message[position])!
                  .digit +
                  shift) %
                10,
            )
            .join('')
    state = applyTransmitterAction(state, {
      type: 'tune',
      settings: { ...relays[configuration].settings, code },
    })
    state = applyTransmitterAction(state, { type: 'transmit' })
  }
  return state
}
