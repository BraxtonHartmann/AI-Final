import { Lobby as BaseLobby } from '../../server/lobby.ts'
import { routeToConsole, stationHandoffs } from './navigation.ts'
import type { RoomView, HatchAction } from '../../shared/protocol.ts'
// Puzzle fixtures traverse the approved hold-only handoffs through actual server rules.
export class Lobby extends BaseLobby {
  walk(code: string, socket: string, cell: number) {
    const own = this.view(code, socket)
    for (const direction of routeToConsole(own.navigation!, {
      x: cell % 10,
      y: Math.floor(cell / 10),
    }))
      this.navigate(socket, direction, own.runId, crypto.randomUUID())
  }
  visit(code: string) {
    const sockets = this.sockets(code)
    if (
      sockets.length !== 2 ||
      sockets.every((s) => this.view(code, s).navigation?.position.open)
    )
      return
    const initial = this.view(code, sockets[0])
    if (
      !initial.navigation ||
      ['escaped', 'evacuating'].includes(initial.phase)
    )
      return
    const roleSockets = Object.fromEntries(
      sockets.map((s) => [this.view(code, s).navigation!.role, s]),
    )
    for (const [role, cell] of stationHandoffs[initial.navigation.sector])
      this.walk(code, roleSockets[role], cell)
    for (const socket of sockets) this.console(socket, true, initial.runId)
  }
  override start(socket: string) {
    const v = super.start(socket)
    this.visit(v.code)
    return this.view(v.code, socket)
  }
  override continue(
    socket: string,
    target: 'pressure' | 'transmitter' | 'hatch' = 'pressure',
    runId?: string,
  ): RoomView {
    const v = super.continue(socket, target, runId)
    this.visit(v.code)
    return this.view(v.code, socket)
  }
  override hatch(
    socket: string,
    action: HatchAction,
    id: string,
    version: number,
    runId?: string,
  ) {
    const result = super.hatch(socket, action, id, version, runId)
    if (result.phase === 'evacuating')
      for (const s of this.sockets(result.code)) this.walk(result.code, s, 97)
    return this.view(result.code, socket)
  }
}
