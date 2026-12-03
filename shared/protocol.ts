export type Role = 'equipment' | 'control'

export type HatchTool = 'screwdriver' | 'cutters' | 'wrench'
export type HatchMark = 'triangle' | 'wave' | 'ring'
export type HatchWire = 'red' | 'blue' | 'yellow'
export interface HatchRepair { open: boolean; switches: Record<HatchMark, boolean>; cut: boolean; tightened: boolean; tripped: boolean }
export interface HatchGuide { switches: Record<HatchMark, boolean>; wire: HatchWire; bolt: HatchMark }
export type HatchAction =
  | { type: 'deposit'; tool: HatchTool }
  | { type: 'collect' | 'open-panel' | 'reset-repair' }
  | { type: 'isolate'; switch: HatchMark; on: boolean }
  | { type: 'cut'; wire: HatchWire }
  | { type: 'tighten'; bolt: HatchMark }
  | { type: 'submit'; code: string }
  | { type: 'arm'; armed: boolean }
  | { type: 'release' }
  | { type: 'reset' }
export interface HatchState {
  configuration: number
  tools: Record<HatchTool, Role | 'box'>
  box: HatchTool | null
  repairStage: 0 | 1 | 2
  repairs: Record<Role, HatchRepair>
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
export type HatchView = Omit<HatchState, 'repairs' | 'configuration'> & { ownRepair: HatchRepair; partnerRepair: { open: boolean; complete: boolean }; guide?: HatchGuide } &
  (
    | { role: 'control' }
    | { role: 'equipment'; plate?: string[]; legend?: HatchSymbol[] }
  )

export const radioFrequencies = Array.from(
  { length: 401 },
  (_, index) => 4000 + index * 10,
)
export const antennaBearings = ['north', 'east', 'south', 'west'] as const
export interface RadioSettings {
  frequencyKHz: number
  bearing: (typeof antennaBearings)[number]
  code: string
}
export type TransmitterAction =
  | { type: 'tune'; settings: RadioSettings }
  | { type: 'transmit' }
  | { type: 'reset' }
export interface TransmitterState {
  status: 'active' | 'unanswered' | 'sent'
  stage: 0 | 1 | 2
  configuration: number
  settings: RadioSettings
  checkpoint: RadioSettings
  version: number
}
export interface TransmissionRow {
  service: string
  settings: RadioSettings
}
export type TransmitterView = {
  status: TransmitterState['status']
  stage: TransmitterState['stage']
  version: number
} & (
  | {
      role: 'equipment'
      settings: RadioSettings
      beacon: string
      message: string[]
    }
  | {
      role: 'control'
      chart: TransmissionRow[]
      legend: { symbol: string; digit: number }[]
      order: number[]
      shift: number
    }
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
  timing?: { startedAt: number; finishedAt: number | null; elapsedMs: number }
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
    | 'evacuating'
    | 'escaped'
  players: PlayerView[]
  power?: PowerView
  pressure?: PressureView
  transmitter?: TransmitterView
  hatch?: HatchView
  navigation?: NavigationView
  replay?: Record<Role, boolean>
}

export type Request =
  | { type: 'navigate'; direction: Direction; runId: string; actionId: string }
  | { type: 'console'; open: boolean; runId: string }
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

export type Direction = 'up' | 'down' | 'left' | 'right'
export interface Explorer {
  x: number
  y: number
  open: boolean
}
export interface MapPoint {
  x: number
  y: number
}
export interface MapGate {
  id: string
  color: string
  edge: [MapPoint, MapPoint]
  open: boolean
  requiredSystem: number
}
export interface MapPlate {
  id: string
  color: string
  position: MapPoint
  held: boolean
  partnerGate: [string, string]
}
export interface NavigationView {
  lightsOn: boolean
  role: Role
  position: Explorer
  sector: number
  progress: number
  layout: { width: number; height: number }
  passages: [number, number][]
  walls: number[][][]
  gates: MapGate[]
  plates: MapPlate[]
  locks: { edge: [MapPoint, MapPoint]; requiredSystem: number; open: boolean }[]
  stations: ({ name: string; system: number } & MapPoint)[]
  target: { name: string; system: number } & MapPoint
  exit: MapPoint
  evacuating: boolean
  atExit: boolean
  partnerAtExit: boolean
}
