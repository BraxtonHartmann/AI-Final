export type Role = 'equipment' | 'control'

export type HatchAction =
  | { type: 'submit'; code: string }
  | { type: 'arm'; armed: boolean }
  | { type: 'release' }
  | { type: 'reset' }
export interface HatchState {
  status: 'locked' | 'rejected' | 'authorized' | 'open'
  armed: Record<Role, boolean>
  version: number
}
export interface HatchSymbol {
  id: string
  label: string
  symbol: string
  digit: string
}
export type HatchView = HatchState &
  (
    | { role: 'control' }
    | { role: 'equipment'; plate: string[]; legend: HatchSymbol[] }
  )

export const radioFrequencies = [4200, 5600, 6800] as const
export const antennaBearings = ['north', 'east', 'south', 'west'] as const
export interface RadioSettings {
  frequencyKHz: (typeof radioFrequencies)[number]
  bearing: (typeof antennaBearings)[number]
  code: string
}
export type TransmitterAction =
  | { type: 'tune'; settings: RadioSettings }
  | { type: 'transmit' }
  | { type: 'reset' }
export interface TransmitterState {
  status: 'active' | 'unanswered' | 'sent'
  settings: RadioSettings
  version: number
}
export interface TransmissionRow {
  service: string
  settings: RadioSettings
}
export type TransmitterView = {
  status: TransmitterState['status']
  version: number
} & (
  | { role: 'equipment'; settings: RadioSettings }
  | { role: 'control'; chart: TransmissionRow[]; targetService: string }
)

export const valves = [
  { id: 'intake', label: 'Triangle', symbol: '△' },
  { id: 'bypass', label: 'Circle', symbol: '○' },
  { id: 'return', label: 'Diamond', symbol: '◇' },
  { id: 'vent', label: 'Square', symbol: '□' },
  { id: 'crossfeed', label: 'Waves', symbol: '≈' },
  { id: 'reserve', label: 'Star', symbol: '✳' },
] as const
export type ValveId = (typeof valves)[number]['id']
export type ValvePosition = 0 | 1 | 2
export type PressureAction =
  | { type: 'valve'; valve: ValveId; position: ValvePosition }
  | { type: 'pump' }
  | { type: 'reset' }
export interface PressureState {
  status: 'active' | 'drained'
  stage: 0 | 1
  configuration: number
  valves: Record<ValveId, ValvePosition>
  checkpoint: Record<ValveId, ValvePosition>
  version: number
}
export type PressureView = {
  status: PressureState['status']
  stage: PressureState['stage']
  version: number
} & (
  | { role: 'control'; valves: Record<ValveId, ValvePosition> }
  | {
      role: 'equipment'
      readings: [number, number, number]
      safeRanges: [number, number][]
      diagram: { valve: ValveId; effects: [number, number, number] }[]
    }
)

export const breakers = [
  { id: 'beacon', label: 'Triangle', symbol: '△' },
  { id: 'coil', label: 'Lightning', symbol: 'ϟ' },
  { id: 'tide', label: 'Waves', symbol: '≈' },
  { id: 'anchor', label: 'Perpendicular', symbol: '⊥' },
  { id: 'ring', label: 'Circle', symbol: '○' },
  { id: 'diamond', label: 'Diamond', symbol: '◇' },
  { id: 'square', label: 'Square', symbol: '□' },
  { id: 'star', label: 'Star', symbol: '✳' },
] as const
export type BreakerId = (typeof breakers)[number]['id']
export type PowerAction =
  { type: 'breaker'; breaker: BreakerId } | { type: 'reset' }
export interface PowerState {
  status: 'active' | 'tripped' | 'restored'
  activated: BreakerId[]
  progress: number
  path: number
  version: number
}
export interface PowerInstruction {
  title: string
  steps: { breaker: BreakerId; on: boolean }[]
}
export type PowerView = Pick<PowerState, 'status' | 'activated' | 'version'> &
  (
    | { role: 'equipment' }
    | {
        role: 'control'
        instructions: (PowerInstruction & { complete: boolean })[]
      }
  )

export interface PlayerView {
  id: string
  role: Role | null
  ready: boolean
  connected: boolean
}

export interface RoomView {
  code: string
  runId: string
  canSkip?: boolean
  revision: number
  phase:
    | 'lobby'
    | 'power'
    | 'power-complete'
    | 'pressure'
    | 'pressure-complete'
    | 'transmitter'
    | 'transmitter-complete'
    | 'hatch'
    | 'escaped'
  players: PlayerView[]
  power?: PowerView
  pressure?: PressureView
  transmitter?: TransmitterView
  hatch?: HatchView
  replay?: Record<Role, boolean>
}

export type Request =
  | { type: 'create' }
  | { type: 'join'; code: string }
  | { type: 'resume'; code: string; token: string }
  | { type: 'role'; role: Role }
  | { type: 'ready'; ready: boolean }
  | { type: 'start' }
  | { type: 'leave' }
  | {
      type: 'continue'
      target?: 'pressure' | 'transmitter' | 'hatch'
      runId?: string
    }
  | {
      type: 'skip'
      target: 'power' | 'pressure' | 'transmitter' | 'hatch'
      runId?: string
    }
  | { type: 'replay'; ready: boolean; runId: string }
  | {
      type: 'hatch'
      action: HatchAction
      actionId: string
      expectedVersion: number
      runId?: string
    }
  | {
      type: 'transmitter'
      runId?: string
      action: TransmitterAction
      actionId: string
      expectedVersion: number
    }
  | {
      type: 'pressure'
      runId?: string
      action: PressureAction
      actionId: string
      expectedVersion: number
    }
  | {
      type: 'power'
      runId?: string
      action: PowerAction
      actionId: string
      expectedVersion: number
    }

export interface Session {
  code: string
  token: string
  playerId: string
}

export type Reply =
  | { ok: true; room: RoomView | null; session?: Session }
  | { ok: false; error: string }

export interface ClientEvents {
  request: (request: Request, acknowledge: (reply: Reply) => void) => void
}

export interface ServerEvents {
  room: (room: RoomView) => void
  expired: () => void
  replaced: () => void
}
