import { randomInt } from 'node:crypto'
import type {
  HatchAction,
  HatchRepair,
  HatchGuide,
  HatchState,
  HatchSymbol,
  HatchView,
  Role,
} from '../shared/protocol.ts'

const plate = ['triangle', 'wave', 'anchor', 'ring']
const legend: HatchSymbol[] = [
  { id: 'ring', label: 'Ring', symbol: '○', digit: '6' },
  { id: 'anchor', label: 'Anchor', symbol: '⊥', digit: '2' },
  { id: 'triangle', label: 'Triangle', symbol: '△', digit: '4' },
  { id: 'wave', label: 'Wave', symbol: '≈', digit: '8' },
]
const releaseCode = plate
  .map((id) => legend.find((row) => row.id === id)!.digit)
  .join('')

const freshRepair = (): HatchRepair => ({ open: false, switches: { triangle: false, wave: false, ring: false }, cut: false, tightened: false, tripped: false })
const configurations: Record<Role, HatchGuide>[] = [
  [['101', 'blue', 'wave'], ['010', 'yellow', 'triangle']],
  [['110', 'yellow', 'ring'], ['001', 'red', 'wave']],
  [['011', 'red', 'triangle'], ['100', 'blue', 'ring']],
  [['100', 'yellow', 'triangle'], ['011', 'red', 'ring']],
  [['010', 'red', 'ring'], ['101', 'blue', 'wave']],
  [['001', 'blue', 'wave'], ['110', 'yellow', 'triangle']],
].map((rows) => Object.fromEntries(rows.map(([bits, wire, bolt], index) => [index === 0 ? 'equipment' : 'control', {
  switches: { triangle: bits[0] === '1', wave: bits[1] === '1', ring: bits[2] === '1' },
  wire, bolt,
}])) as Record<Role, HatchGuide>)

export function nextHatchConfiguration(previous: number): number {
  const choices = configurations.map((_, index) => index).filter(index => {
    if (!configurations[previous]) return true
    return (['equipment', 'control'] as const).every(role => {
      const current = configurations[previous][role], candidate = configurations[index][role]
      return current.wire !== candidate.wire && current.bolt !== candidate.bolt && JSON.stringify(current.switches) !== JSON.stringify(candidate.switches)
    })
  })
  return choices[randomInt(choices.length)]
}
export function initialHatch(configuration = 0): HatchState {
  if (!Number.isInteger(configuration) || !configurations[configuration]) throw new Error('Invalid hatch configuration.')
  return {
    configuration,
    status: 'locked',
    tools: { screwdriver: 'equipment', cutters: 'control', wrench: 'equipment' },
    box: null,
    repairStage: 0,
    repairs: { equipment: freshRepair(), control: freshRepair() },
    armed: { equipment: false, control: false },
    version: 0,
  }
}

export function applyHatchAction(
  state: HatchState,
  action: HatchAction,
  role: Role,
): HatchState {
  if (state.status === 'open') throw new Error('The hatch is already open.')
  const next: HatchState = structuredClone(state)
  const own = next.repairs[role]
  const guide = configurations[state.configuration][role]
  const has = (tool: keyof HatchState['tools']) => {
    if (next.tools[tool] !== role) throw new Error(`You must own the ${tool}. Ask your partner to transfer it.`)
  }
  const repairActions = ['deposit', 'collect', 'open-panel', 'isolate', 'cut', 'tighten', 'reset-repair']
  if (repairActions.includes(action.type)) {
    if (action.type === 'deposit') {
      if (next.box) throw new Error('The transfer box already contains a tool.')
      has(action.tool)
      next.box = action.tool
      next.tools[action.tool] = 'box'
    } else if (action.type === 'collect') {
      if (!next.box) throw new Error('The transfer box is empty.')
      next.tools[next.box] = role
      next.box = null
    } else if (action.type === 'open-panel') {
      has('screwdriver')
      if (own.open) throw new Error('Your panel is already open.')
      own.open = true
    } else {
      if (!own.open || next.repairStage === 0) throw new Error('Open both maintenance panels first.')
      if (next.repairStage === 2) throw new Error('Both repairs are already complete.')
      if (action.type === 'reset-repair') {
        if (own.tightened) throw new Error('Your repair is already complete.')
        own.tripped = false
        if (!own.cut) own.switches = freshRepair().switches
      } else {
        if (own.tripped) throw new Error('Reset your repair interlock before continuing.')
        if (action.type === 'isolate') {
          if (own.cut) throw new Error('Isolation is locked after the wire is cut.')
          own.switches[action.switch] = action.on
        } else if (action.type === 'cut') {
          has('cutters')
          if (own.cut) throw new Error('The wire repair is already complete.')
          const isolated = (Object.keys(guide.switches) as (keyof HatchGuide['switches'])[]).every(key => own.switches[key] === guide.switches[key])
          if (!isolated || action.wire !== guide.wire) own.tripped = true
          else own.cut = true
        } else if (action.type === 'tighten') {
          has('wrench')
          if (!own.cut) throw new Error('Isolate and cut the correct wire first.')
          if (own.tightened) throw new Error('Your repair is already complete.')
          if (action.bolt !== guide.bolt) own.tripped = true
          else own.tightened = true
        }
      }
    }
    next.repairStage = next.repairs.equipment.tightened && next.repairs.control.tightened ? 2 : next.repairs.equipment.open && next.repairs.control.open ? 1 : 0
    next.version++
    return next
  }
  if (action.type !== 'arm' && role !== 'control')
    throw new Error(
      'Only Control can enter codes, reset, or release the hatch.',
    )
  if (action.type === 'reset')
    return { ...state, status: 'locked', armed: { equipment: false, control: false }, version: state.version + 1 }
  if (state.repairStage !== 2) throw new Error('Complete both repair stages before authorizing release.')
  if (action.type === 'submit') {
    if (state.status === 'authorized')
      throw new Error(
        'Release already authorized. Arm both sides or reset the keypad.',
      )
    return {
      ...state,
      status: action.code === releaseCode ? 'authorized' : 'rejected',
      armed: { equipment: false, control: false },
      version: state.version + 1,
    }
  }
  if (state.status !== 'authorized')
    throw new Error('Enter the correct code to authorize the release first.')
  if (action.type === 'arm')
    return {
      ...state,
      armed: { ...state.armed, [role]: action.armed },
      version: state.version + 1,
    }
  if (!state.armed.equipment || !state.armed.control)
    throw new Error('Both players must arm their side before release.')
  return { ...state, status: 'open', version: state.version + 1 }
}

export function hatchView(state: HatchState, role: Role): HatchView {
  const publicState = {
    tools: { ...state.tools },
    box: state.box,
    repairStage: state.repairStage,
    ownRepair: structuredClone(state.repairs[role]),
    partnerRepair: { open: state.repairs[role === 'equipment' ? 'control' : 'equipment'].open, complete: state.repairs[role === 'equipment' ? 'control' : 'equipment'].tightened },
    ...(state.repairs[role === 'equipment' ? 'control' : 'equipment'].open ? { guide: structuredClone(configurations[state.configuration][role === 'equipment' ? 'control' : 'equipment']) } : {}),
    status: state.status,
    armed: { ...state.armed },
    version: state.version,
  }
  if (role === 'control') return { ...publicState, role }
  return {
    ...publicState,
    role,
    ...(state.repairStage === 2 ? { plate: [...plate], legend: legend.map((row) => ({ ...row })) } : {}),
  }
}
