import type { HatchAction, Role } from '../../shared/protocol.ts'
export const repairSteps: [Role, HatchAction][] = [
  ['equipment', { type: 'open-panel' }],
  ['equipment', { type: 'deposit', tool: 'screwdriver' }],
  ['control', { type: 'collect' }],
  ['control', { type: 'open-panel' }],
  ['control', { type: 'deposit', tool: 'cutters' }],
  ['equipment', { type: 'collect' }],
  ['equipment', { type: 'isolate', switch: 'triangle', on: true }],
  ['equipment', { type: 'isolate', switch: 'ring', on: true }],
  ['equipment', { type: 'cut', wire: 'blue' }],
  ['equipment', { type: 'deposit', tool: 'cutters' }],
  ['control', { type: 'collect' }],
  ['control', { type: 'isolate', switch: 'wave', on: true }],
  ['control', { type: 'cut', wire: 'yellow' }],
  ['equipment', { type: 'tighten', bolt: 'wave' }],
  ['equipment', { type: 'deposit', tool: 'wrench' }],
  ['control', { type: 'collect' }],
  ['control', { type: 'tighten', bolt: 'triangle' }],
]

export const repairActionCount = repairSteps.length
export function repairLobby(lobby: import('../../server/lobby.ts').Lobby, code: string, equipment = 'equipment', control = 'control') {
  const act = (role: Role, action: HatchAction) => {
    const socket = role === 'equipment' ? equipment : control
    const view = lobby.view(code, socket)
    lobby.hatch(socket, action, crypto.randomUUID(), view.hatch!.version, view.runId)
  }
  for (const [role, action] of repairSteps.slice(0, 6)) act(role, action)
  for (const role of ['equipment', 'control'] as const) {
    const guide = lobby.view(code, role === 'equipment' ? control : equipment).hatch!.guide!
    for (const mark of ['triangle', 'wave', 'ring'] as const) if (guide.switches[mark]) act(role, { type: 'isolate', switch: mark, on: true })
    act(role, { type: 'cut', wire: guide.wire })
    if (role === 'equipment') {
      act(role, { type: 'deposit', tool: 'cutters' })
      act('control', { type: 'collect' })
    }
  }
  for (const role of ['equipment', 'control'] as const) {
    const guide = lobby.view(code, role === 'equipment' ? control : equipment).hatch!.guide!
    act(role, { type: 'tighten', bolt: guide.bolt })
    if (role === 'equipment') {
      act(role, { type: 'deposit', tool: 'wrench' })
      act('control', { type: 'collect' })
    }
  }
}
