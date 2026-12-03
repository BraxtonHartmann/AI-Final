import { cellPoint, bothAtExit } from './navigation.ts'
import { stationCells } from './maze-layouts.ts'
import {
  initialNavigation,
  moveExplorer,
  openConsole,
  navigationView,
  sectorForPhase,
  unlockedSector,
} from './navigation.ts'
import type { NavigationState } from './navigation.ts'
import type { Direction } from '../shared/protocol.ts'
import { randomBytes, randomInt, randomUUID } from 'node:crypto'
import type {
  HatchAction,
  HatchState,
  PowerAction,
  PowerState,
  PressureAction,
  PressureState,
  Request,
  TransmitterAction,
  TransmitterState,
  Role,
  RoomView,
  Session,
} from '../shared/protocol.ts'
import {
  applyPowerAction,
  initialPower,
  powerView,
  completedPower,
  nextPowerPath,
} from './power.ts'
import {
  completedPressure,
  nextPressureConfiguration,
  applyPressureAction,
  initialPressure,
  pressureView,
} from './pressure.ts'

import {
  completedTransmitter,
  nextTransmitterConfiguration,
  applyTransmitterAction,
  initialTransmitter,
  transmitterView,
} from './transmitter.ts'

import { applyHatchAction, initialHatch, hatchView, nextHatchConfiguration } from './hatch.ts'

interface Player {
  id: string
  token: string
  socketId: string | null
  disconnectedAt: number | null
  role: Role | null
  ready: boolean
}

interface Room {
  code: string
  runId: string
  startedAt: number | null
  finishedAt: number | null
  requireRunId: boolean
  replay: Record<Role, boolean>
  hatch: HatchState
  revision: number
  phase: RoomView['phase']
  players: Player[]
  updatedAt: number
  power: PowerState
  pressure: PressureState
  transmitter: TransmitterState
  navigation: NavigationState
  actions: Map<string, string>
}

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const seatTimeout = 5 * 60_000
const roomTimeout = 30 * 60_000

export class Lobby {
  private rooms = new Map<string, Room>()
  private connections = new Map<string, string>()
  private now: () => number
  private allowPuzzleSkip: boolean
  private choosePressureConfiguration: (previous: number) => number
  private chooseHatchConfiguration: (previous: number) => number
  private choosePowerPath: (previous: number) => number

  constructor(
    now = Date.now,
    allowPuzzleSkip = false,
    choosePowerPath = nextPowerPath,
    choosePressureConfiguration = nextPressureConfiguration,
    chooseHatchConfiguration = nextHatchConfiguration,
  ) {
    this.chooseHatchConfiguration = chooseHatchConfiguration
    this.now = now
    this.allowPuzzleSkip = allowPuzzleSkip
    this.choosePowerPath = choosePowerPath
    this.choosePressureConfiguration = choosePressureConfiguration
  }

  private room(code: string) {
    const room = this.rooms.get(code)
    if (!room)
      throw new Error(
        'Room unavailable or expired. Check the code or create a new room.',
      )
    return room
  }

  private member(socketId: string) {
    const code = this.connections.get(socketId)
    if (!code) throw new Error('Join a room first.')
    const room = this.room(code)
    const player = room.players.find((entry) => entry.socketId === socketId)
    if (!player) throw new Error('Join a room first.')
    return { room, player }
  }

  private available(socketId: string) {
    if (this.connections.has(socketId))
      throw new Error('You are already in a room. Leave it first.')
  }

  private changed(room: Room) {
    room.revision += 1
    room.updatedAt = this.now()
    return this.view(room.code)
  }

  view(code: string, socketId?: string): RoomView {
    const room = this.room(code)
    const player = room.players.find((entry) => entry.socketId === socketId)
    return {
      code: room.code,
      runId: room.runId,
      ...(room.startedAt !== null ? { timing: {
        startedAt: room.startedAt,
        finishedAt: room.finishedAt,
        elapsedMs: Math.max(0, (room.finishedAt ?? this.now()) - room.startedAt),
      } } : {}),
      ...(this.allowPuzzleSkip ? { canSkip: true } : {}),
      revision: room.revision,
      phase: room.phase,
      players: room.players.map((player) => ({
        id: player.id,
        role: player.role,
        ready: player.ready,
        connected: player.socketId !== null,
      })),
      ...((room.phase === 'power' || room.phase === 'power-complete') &&
      player?.role
        ? { power: powerView(room.power, player.role) }
        : {}),
      ...((room.phase === 'pressure' || room.phase === 'pressure-complete') &&
      player?.role
        ? { pressure: pressureView(room.pressure, player.role) }
        : {}),
      ...((room.phase === 'transmitter' ||
        room.phase === 'transmitter-complete') &&
      player?.role
        ? { transmitter: transmitterView(room.transmitter, player.role) }
        : {}),
      ...((room.phase === 'hatch' ||
        room.phase === 'evacuating' ||
        room.phase === 'escaped') &&
      player?.role
        ? { hatch: hatchView(room.hatch, player.role) }
        : {}),
      ...(player?.role && room.phase !== 'lobby'
        ? {
            navigation: navigationView(
              room.navigation,
              player.role,
              sectorForPhase(room.phase),
              unlockedSector(room.phase),
              room.power.status === 'restored',
            ),
          }
        : {}),
      ...(room.phase === 'escaped' ? { replay: { ...room.replay } } : {}),
    }
  }

  codes() {
    return [...this.rooms.keys()]
  }

  sockets(code: string) {
    return this.room(code).players.flatMap((player) =>
      player.socketId ? [player.socketId] : [],
    )
  }

  private add(room: Room, socketId: string) {
    const player: Player = {
      id: randomUUID(),
      token: randomBytes(32).toString('hex'),
      socketId,
      disconnectedAt: null,
      role: null,
      ready: false,
    }
    room.players.push(player)
    this.connections.set(socketId, room.code)
    const session: Session = {
      code: room.code,
      token: player.token,
      playerId: player.id,
    }
    return { room: this.changed(room), session }
  }

  create(socketId: string) {
    this.available(socketId)
    if (this.rooms.size >= 500)
      throw new Error('Station capacity reached. Try again later.')
    let code: string
    do {
      code = Array.from(
        { length: 6 },
        () => alphabet[randomInt(alphabet.length)],
      ).join('')
    } while (this.rooms.has(code))
    const room: Room = {
      code,
      runId: randomUUID(),
      startedAt: null,
      finishedAt: null,
      requireRunId: false,
      replay: { equipment: false, control: false },
      hatch: initialHatch(this.chooseHatchConfiguration(-1)),
      revision: 0,
      phase: 'lobby',
      players: [],
      updatedAt: this.now(),
      power: initialPower(this.choosePowerPath(-1)),
      pressure: initialPressure(this.choosePressureConfiguration(-1)),
      transmitter: initialTransmitter(nextTransmitterConfiguration(-1)),
      navigation: initialNavigation(),
      actions: new Map(),
    }
    this.rooms.set(code, room)
    return this.add(room, socketId)
  }

  join(socketId: string, code: string) {
    this.available(socketId)
    const room = this.room(code)
    if (room.phase !== 'lobby')
      throw new Error('This session has already started.')
    if (room.players.length >= 2)
      throw new Error(
        'Room is full. Disconnected seats are reserved for five minutes.',
      )
    return this.add(room, socketId)
  }

  resume(socketId: string, code: string, token: string) {
    this.available(socketId)
    const room = this.room(code)
    const player = room.players.find((entry) => entry.token === token)
    if (
      !player ||
      (player.disconnectedAt !== null &&
        this.now() - player.disconnectedAt >= seatTimeout)
    ) {
      throw new Error(
        'Session expired. Join an available room or create a new one.',
      )
    }
    const replacedSocket = player.socketId
    if (replacedSocket) this.connections.delete(replacedSocket)
    player.socketId = socketId
    player.disconnectedAt = null
    player.ready = false
    this.withdrawConsent(room, player)
    this.connections.set(socketId, code)
    this.changed(room)
    return {
      room: this.view(code, socketId),
      session: { code, token, playerId: player.id },
      replacedSocket,
    }
  }

  role(socketId: string, role: Role) {
    const { room, player } = this.member(socketId)
    if (room.phase !== 'lobby') throw new Error('Session already started.')
    if (
      room.players.some(
        (entry) => entry.id !== player.id && entry.role === role,
      )
    ) {
      throw new Error('That role is already taken.')
    }
    if (player.role === role) return this.view(room.code)
    player.role = role
    player.ready = false
    return this.changed(room)
  }

  ready(socketId: string, ready: boolean) {
    const { room, player } = this.member(socketId)
    if (room.phase !== 'lobby') throw new Error('Session already started.')
    if (!player.role) throw new Error('Choose a role before getting ready.')
    if (player.ready === ready) return this.view(room.code)
    player.ready = ready
    return this.changed(room)
  }

  start(socketId: string) {
    const { room } = this.member(socketId)
    if (room.phase !== 'lobby') return this.view(room.code, socketId)
    if (
      room.players.length !== 2 ||
      !room.players.every(
        (player) => player.role && player.ready && player.socketId,
      )
    ) {
      throw new Error(
        'Both players must be connected, assigned a role, and ready.',
      )
    }
    room.phase = 'power'
    room.power = initialPower(this.choosePowerPath(room.power.path))
    room.pressure = initialPressure(
      this.choosePressureConfiguration(room.pressure.configuration),
    )
    room.transmitter = initialTransmitter(
      nextTransmitterConfiguration(room.transmitter.configuration),
    )
    room.hatch = initialHatch(this.chooseHatchConfiguration(room.hatch.configuration))
    this.resetPuzzles(room)
    room.startedAt = this.now()
    this.changed(room)
    return this.view(room.code, socketId)
  }

  power(
    socketId: string,
    action: PowerAction,
    actionId: string,
    expectedVersion: number,
    runId?: string,
  ) {
    return this.applyPuzzle(socketId, {
      type: 'power',
      runId,
      action,
      actionId,
      expectedVersion,
    })
  }

  pressure(
    socketId: string,
    action: PressureAction,
    actionId: string,
    expectedVersion: number,
    runId?: string,
  ) {
    return this.applyPuzzle(socketId, {
      type: 'pressure',
      runId,
      action,
      actionId,
      expectedVersion,
    })
  }

  transmitter(
    socketId: string,
    action: TransmitterAction,
    actionId: string,
    expectedVersion: number,
    runId?: string,
  ) {
    return this.applyPuzzle(socketId, {
      type: 'transmitter',
      runId,
      action,
      actionId,
      expectedVersion,
    })
  }

  hatch(
    socketId: string,
    action: HatchAction,
    actionId: string,
    expectedVersion: number,
    runId?: string,
  ) {
    return this.applyPuzzle(socketId, {
      type: 'hatch',
      action,
      actionId,
      expectedVersion,
      runId,
    })
  }

  private resetPuzzles(room: Room) {
    room.startedAt = null
    room.finishedAt = null
    room.navigation = initialNavigation()
    room.power = initialPower(room.power.path)
    room.pressure = initialPressure(room.pressure.configuration)
    room.transmitter = initialTransmitter(room.transmitter.configuration)
    room.hatch = initialHatch(room.hatch.configuration)
    room.replay = { equipment: false, control: false }
    room.actions.clear()
  }

  private returnToLobby(room: Room) {
    room.runId = randomUUID()
    room.requireRunId = true
    room.phase = 'lobby'
    this.resetPuzzles(room)
    room.players.forEach((entry) => {
      entry.ready = false
    })
  }

  private checkRun(room: Room, runId?: string) {
    if ((room.requireRunId || runId !== undefined) && runId !== room.runId)
      throw new Error(
        'This run has changed. Refresh to use the current room state.',
      )
  }

  continue(
    socketId: string,
    target: 'pressure' | 'transmitter' | 'hatch' = 'pressure',
    runId?: string,
  ) {
    const { room } = this.member(socketId)
    this.checkRun(room, runId)
    const stages = [
      'lobby',
      'power',
      'power-complete',
      'pressure',
      'pressure-complete',
      'transmitter',
      'transmitter-complete',
      'hatch',
      'evacuating',
      'escaped',
    ]
    if (stages.indexOf(room.phase) >= stages.indexOf(target))
      return this.view(room.code, socketId)
    const requiredPhase = {
      pressure: 'power-complete',
      transmitter: 'pressure-complete',
      hatch: 'transmitter-complete',
    }[target]
    if (room.phase !== requiredPhase)
      throw new Error(
        target === 'pressure'
          ? 'Restore power before continuing to the airlock.'
          : target === 'transmitter'
            ? 'Drain the airlock before continuing to the transmitter.'
            : 'Receive rescue acknowledgment before continuing to the hatch.',
      )
    if (
      room.players.length !== 2 ||
      !room.players.every((entry) => entry.socketId)
    )
      throw new Error('Wait for your partner to reconnect.')
    room.phase = target
    room.navigation.equipment.open = false
    room.navigation.control.open = false
    this.changed(room)
    return this.view(room.code, socketId)
  }

  skip(
    socketId: string,
    target: 'power' | 'pressure' | 'transmitter' | 'hatch',
    runId?: string,
  ) {
    if (!this.allowPuzzleSkip)
      throw new Error('Puzzle skipping is disabled on this server.')
    const { room } = this.member(socketId)
    this.checkRun(room, runId)
    if (
      room.players.length !== 2 ||
      !room.players.every((player) => player.socketId && player.role)
    )
      throw new Error(
        'Both players must be connected and have a role before skipping.',
      )
    this.returnToLobby(room)
    room.power = initialPower(this.choosePowerPath(room.power.path))
    room.pressure = initialPressure(
      this.choosePressureConfiguration(room.pressure.configuration),
    )
    room.transmitter = initialTransmitter(
      nextTransmitterConfiguration(room.transmitter.configuration),
    )
    const index = ['power', 'pressure', 'transmitter', 'hatch'].indexOf(target)
    if (index > 0) room.power = completedPower(room.power.path)
    if (index > 1)
      room.pressure = completedPressure(room.pressure.configuration)
    if (index > 2)
      room.transmitter = completedTransmitter(room.transmitter.configuration)
    room.hatch = initialHatch(this.chooseHatchConfiguration(room.hatch.configuration))
    room.phase = target
    room.startedAt = this.now()
    room.navigation.equipment = {
      ...cellPoint(stationCells.equipment[index]),
      open: true,
    }
    room.navigation.control = {
      ...cellPoint(stationCells.control[index]),
      open: true,
    }
    this.changed(room)
    return this.view(room.code, socketId)
  }

  replay(socketId: string, ready: boolean, runId: string) {
    const { room, player } = this.member(socketId)
    this.checkRun(room, runId)
    if (room.phase !== 'escaped' || !player.role)
      throw new Error('Finish the escape before requesting a replay.')
    if (
      room.players.length !== 2 ||
      !room.players.every((entry) => entry.socketId)
    )
      throw new Error('Wait for your partner to reconnect.')
    room.replay[player.role] = ready
    if (room.replay.equipment && room.replay.control) {
      this.returnToLobby(room)
    }
    this.changed(room)
    return this.view(room.code, socketId)
  }

  navigate(
    socketId: string,
    direction: Direction,
    runId: string,
    actionId: string,
  ) {
    const { room, player } = this.member(socketId)
    this.checkRun(room, runId)
    this.checkExploration(room, player)
    const key = `${player.id}:${actionId}`
    if (room.navigation.moves[key]) {
      if (room.navigation.moves[key] !== direction)
        throw new Error(
          'Movement action ID was already used for a different direction.',
        )
      return this.view(room.code, socketId)
    }
    if (Object.keys(room.navigation.moves).length >= 4096)
      throw new Error('Exploration move limit reached. Start a new run.')
    room.navigation = moveExplorer(
      room.navigation,
      player.role!,
      direction,
      unlockedSector(room.phase),
    )
    room.navigation.moves = { ...room.navigation.moves, [key]: direction }
    if (room.phase === 'evacuating' && bothAtExit(room.navigation))
      room.phase = 'escaped'
    this.changed(room)
    return this.view(room.code, socketId)
  }

  console(socketId: string, open: boolean, runId: string) {
    const { room, player } = this.member(socketId)
    this.checkRun(room, runId)
    this.checkExploration(room, player)
    if (open && room.phase === 'evacuating')
      throw new Error('Hatch released. Walk to the exit at H10.')
    if (open)
      room.navigation = openConsole(
        room.navigation,
        player.role!,
        sectorForPhase(room.phase),
      )
    else
      room.navigation = {
        ...room.navigation,
        [player.role!]: { ...room.navigation[player.role!], open: false },
      }
    this.changed(room)
    return this.view(room.code, socketId)
  }

  private checkExploration(room: Room, player: Player) {
    if (!player.role || room.phase === 'lobby' || room.phase === 'escaped')
      throw new Error('Exploration requires an active station run.')
    if (
      room.players.length !== 2 ||
      !room.players.every((entry) => entry.socketId)
    )
      throw new Error('Wait for your partner to reconnect before exploring.')
  }

  private applyPuzzle(
    socketId: string,
    request: Extract<
      Request,
      { type: 'power' | 'pressure' | 'transmitter' | 'hatch' }
    >,
  ) {
    const { room, player } = this.member(socketId)
    this.checkRun(room, request.runId)
    const requiredRole = request.type === 'pressure' ? 'control' : 'equipment'
    if (request.type !== 'hatch' && player.role !== requiredRole)
      throw new Error(
        request.type === 'power'
          ? 'Only the equipment operator can use the breaker panel.'
          : request.type === 'pressure'
            ? 'Only the control room analyst can operate the valves and pump.'
            : 'Only the equipment operator can tune and transmit.',
      )
    if (room.phase === 'lobby')
      throw new Error('Start the session before using the panel.')
    if (
      room.players.length !== 2 ||
      !room.players.every((entry) => entry.socketId)
    )
      throw new Error(
        'Wait for your partner to reconnect before using the panel.',
      )
    const key = `${player.id}:${request.actionId}`
    const fingerprint = JSON.stringify({
      type: request.type,
      action: request.action,
      expectedVersion: request.expectedVersion,
    })
    const previous = room.actions.get(key)
    if (previous) {
      if (previous !== fingerprint)
        throw new Error('Action ID was already used for a different action.')
      return this.view(room.code, socketId)
    }
    if (room.phase !== request.type) {
      if (request.type === 'power' && room.power.status === 'restored')
        throw new Error('Power is already restored.')
      if (request.type === 'pressure' && room.pressure.status === 'drained')
        throw new Error('The airlock is already drained.')
      if (request.type === 'transmitter' && room.transmitter.status === 'sent')
        throw new Error('Rescue has already acknowledged the signal.')
      if (request.type === 'hatch' && room.hatch.status === 'open')
        throw new Error('The hatch is already open.')
      throw new Error('This puzzle is not active yet.')
    }
    if (request.expectedVersion !== room[request.type].version)
      throw new Error('Panel changed. Check the latest state and try again.')
    if (!player.role || !room.navigation[player.role].open)
      throw new Error(
        'Walk to your objective console and interact before using this panel.',
      )
    if (room.actions.size >= 1024)
      throw new Error(
        'Puzzle action limit reached. Leave and start a new session.',
      )
    if (request.type === 'power') {
      room.power = applyPowerAction(room.power, request.action)
      if (room.power.status === 'restored') room.phase = 'power-complete'
    } else if (request.type === 'pressure') {
      room.pressure = applyPressureAction(room.pressure, request.action)
      if (room.pressure.status === 'drained') room.phase = 'pressure-complete'
    } else if (request.type === 'transmitter') {
      room.transmitter = applyTransmitterAction(
        room.transmitter,
        request.action,
      )
      if (room.transmitter.status === 'sent')
        room.phase = 'transmitter-complete'
    } else {
      if (!player.role) throw new Error('Choose a role before using the hatch.')
      room.hatch = applyHatchAction(room.hatch, request.action, player.role)
      if (room.hatch.status === 'open') {
        room.phase = 'escaped'
        room.finishedAt = this.now()
        room.navigation.equipment.open = false
        room.navigation.control.open = false
      }
    }
    room.actions.set(key, fingerprint)
    this.changed(room)
    return this.view(room.code, socketId)
  }

  leave(socketId: string) {
    const { room, player } = this.member(socketId)
    this.connections.delete(socketId)
    room.players = room.players.filter((entry) => entry.id !== player.id)
    if (room.players.length === 0) this.rooms.delete(room.code)
    else {
      this.returnToLobby(room)
      this.changed(room)
    }
    return room.code
  }

  disconnect(socketId: string) {
    if (!this.connections.has(socketId)) return
    const { room, player } = this.member(socketId)
    this.connections.delete(socketId)
    player.socketId = null
    player.disconnectedAt = this.now()
    player.ready = false
    this.withdrawConsent(room, player)
    this.changed(room)
  }

  private withdrawConsent(room: Room, player: Player) {
    if (!player.role) return
    room.replay[player.role] = false
    if (room.phase === 'hatch' && room.hatch.armed[player.role])
      room.hatch = applyHatchAction(
        room.hatch,
        { type: 'arm', armed: false },
        player.role,
      )
  }

  sweep() {
    const expiredSockets: string[] = []
    for (const room of this.rooms.values()) {
      if (this.now() - room.updatedAt >= roomTimeout) {
        for (const socketId of this.sockets(room.code)) {
          this.connections.delete(socketId)
          expiredSockets.push(socketId)
        }
        this.rooms.delete(room.code)
        continue
      }
      const remaining = room.players.filter(
        (player) =>
          player.disconnectedAt === null ||
          this.now() - player.disconnectedAt < seatTimeout,
      )
      if (remaining.length === room.players.length) continue
      room.players = remaining
      if (remaining.length === 0) this.rooms.delete(room.code)
      else {
        this.returnToLobby(room)
        this.changed(room)
      }
    }
    return expiredSockets
  }
}
