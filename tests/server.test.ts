import { repairSteps, repairActionCount } from './helpers/hatch.ts'
import { routeToConsole, stationHandoffs } from './helpers/navigation.ts'
import { decodeRadio } from './helpers/transmitter.ts'
import { pressureProcedure } from './helpers/pressure.ts'
import { powerProcedure } from './helpers/power.ts'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { test } from 'node:test'
import { io } from 'socket.io-client'
import type { Socket } from 'socket.io-client'
import type {
  ClientEvents,
  Reply,
  Request,
  ServerEvents,
} from '../shared/protocol.ts'
import { createLobbyServer } from '../server/server.ts'

test('real clients handle role races, room isolation, reconnect, and invalid requests', async (t) => {
  const server = createLobbyServer({
    choosePowerPath: () => 0,
    choosePressureConfiguration: () => 0,
    chooseHatchConfiguration: () => 0,
  })
  server.http.listen(0, '127.0.0.1')
  await once(server.http, 'listening')
  const address = server.http.address()
  assert.ok(address && typeof address !== 'string')
  const clients: Socket<ServerEvents, ClientEvents>[] = []
  t.after(async () => {
    clients.forEach((client) => client.disconnect())
    await server.close()
  })
  async function connect() {
    const socket: Socket<ServerEvents, ClientEvents> = io(
      `http://127.0.0.1:${(address as { port: number }).port}`,
      { forceNew: true },
    )
    clients.push(socket)
    await new Promise<void>((resolve, reject) => {
      socket.once('connect', resolve)
      socket.once('connect_error', reject)
    })
    return socket
  }
  function send(
    socket: Socket<ServerEvents, ClientEvents>,
    request: Request,
  ): Promise<Reply> {
    return socket.timeout(2000).emitWithAck('request', request)
  }
  async function walk(
    client: Socket<ServerEvents, ClientEvents>,
    cell: number,
  ) {
    const own = await send(client, { type: 'start' })
    assert.ok(own.ok && own.room?.navigation)
    for (const direction of routeToConsole(own.room.navigation, {
      x: cell % 10,
      y: Math.floor(cell / 10),
    }))
      assert.ok(
        (
          await send(client, {
            type: 'navigate',
            direction,
            runId: own.room.runId,
            actionId: crypto.randomUUID(),
          })
        ).ok,
      )
  }
  async function visitConsoles(
    first: Socket<ServerEvents, ClientEvents>,
    second: Socket<ServerEvents, ClientEvents>,
  ) {
    const initial = await send(first, { type: 'start' })
    assert.ok(initial.ok && initial.room?.navigation)
    const clientsByRole = { equipment: first, control: second }
    for (const [role, cell] of stationHandoffs[initial.room.navigation.sector])
      await walk(clientsByRole[role], cell)
    for (const client of [first, second])
      assert.ok(
        (
          await send(client, {
            type: 'console',
            open: true,
            runId: initial.room.runId,
          })
        ).ok,
      )
  }
  const [a, b, c, other] = await Promise.all([
    connect(),
    connect(),
    connect(),
    connect(),
  ])
  const created = await send(a, { type: 'create' })
  assert.ok(created.ok && created.session)
  assert.equal(created.room?.canSkip, undefined)
  assert.equal((await send(a, { type: 'skip', target: 'hatch' })).ok, false)
  const session = created.session
  assert.equal((await send(b, { type: 'join', code: session.code })).ok, true)
  assert.equal((await send(c, { type: 'join', code: session.code })).ok, false)
  assert.equal((await send(c, { type: 'start' })).ok, false)
  const roles = await Promise.all([
    send(a, { type: 'role', role: 'equipment' }),
    send(b, { type: 'role', role: 'equipment' }),
  ])
  assert.equal(roles.filter((result) => result.ok).length, 1)
  const winner = roles[0].ok ? a : b
  const loser = winner === a ? b : a
  await send(loser, { type: 'role', role: 'control' })
  await send(winner, { type: 'ready', ready: true })
  await send(loser, { type: 'ready', ready: true })
  const started = await send(a, { type: 'start' })
  assert.ok(started.ok && started.room?.phase === 'power')
  for (const invalid of [
    {
      type: 'navigate',
      direction: ['up'],
      runId: started.ok ? started.room?.runId : '',
      actionId: 'bad-direction',
    },
    { type: 'navigate', direction: 'up', runId: 42, actionId: 'bad-run' },
    {
      type: 'navigate',
      direction: 'up',
      runId: started.ok ? started.room?.runId : '',
      actionId: {},
    },
    {
      type: 'console',
      open: 'yes',
      runId: started.ok ? started.room?.runId : '',
    },
  ])
    assert.equal((await send(winner, invalid as unknown as Request)).ok, false)
  await visitConsoles(winner, loser)
  const operatorView = await send(winner, { type: 'start' })
  const analystView = await send(loser, { type: 'start' })
  assert.ok(operatorView.ok && operatorView.room?.power?.role === 'equipment')
  assert.equal('instructions' in operatorView.room.power, false)
  assert.equal('damaged' in operatorView.room.power, false)
  assert.ok(analystView.ok && analystView.room?.power?.role === 'control')
  assert.deepEqual(
    analystView.room.power.instructions.flatMap((block) =>
      block.steps.map((step) => step.breaker),
    ),
    powerProcedure,
  )

  const action: Request = {
    type: 'power',
    action: { type: 'breaker', breaker: 'beacon' },
    actionId: 'network-first',
    expectedVersion: 0,
  }
  assert.equal((await send(loser, action)).ok, false)
  const broadcasts: string[] = []
  winner.on('room', (room) => {
    if (room.power) broadcasts.push(JSON.stringify(room.power))
  })
  const moved = await send(winner, action)
  assert.ok(moved.ok && moved.room?.power?.version === 1)
  const repeated = await send(winner, action)
  assert.ok(repeated.ok && repeated.room?.power?.version === 1)
  for (const invalid of [
    { ...action, actionId: {}, expectedVersion: 1 },
    { ...action, expectedVersion: '1' },
    { ...action, expectedVersion: -1 },
    { ...action, action: { type: 'breaker', breaker: 'unknown' } },
  ])
    assert.equal((await send(winner, invalid as unknown as Request)).ok, false)
  assert.ok(broadcasts.length > 0)
  assert.ok(
    broadcasts.every(
      (value) =>
        !value.includes('instructions') &&
        !value.includes('progress') &&
        !value.includes('damaged'),
    ),
  )
  const isolated = await send(other, { type: 'create' })
  assert.ok(isolated.ok && isolated.room)
  assert.notEqual(isolated.room.code, session.code)
  const seenCodes: string[] = []
  other.on('room', (room) => seenCodes.push(room.code))
  const reconnected = await connect()
  assert.equal(
    (
      await send(reconnected, {
        type: 'resume',
        code: session.code,
        token: 'f'.repeat(64),
      })
    ).ok,
    false,
  )
  const restored = await send(reconnected, {
    type: 'resume',
    code: session.code,
    token: session.token,
  })
  assert.ok(restored.ok && restored.room?.phase === 'power')
  assert.equal(a.connected, false)
  assert.equal(JSON.stringify(restored.room).includes(session.token), false)
  const malformed = await send(c, {
    type: 'role',
    role: 'admin',
  } as unknown as Request)
  assert.equal(malformed.ok, false)
  assert.ok(seenCodes.every((code) => code === isolated.room?.code))
  const equipment = winner === a ? reconnected : winner
  const control = loser === a ? reconnected : loser
  for (const [index, breaker] of powerProcedure.entries()) {
    if (index > 0)
      await send(equipment, {
        type: 'power',
        action: { type: 'breaker', breaker },
        actionId: `remaining-${index}`,
        expectedVersion: index,
      })
  }
  const controls = await send(control, { type: 'continue' })
  assert.ok(controls.ok && controls.room?.pressure?.role === 'control')
  assert.equal('readings' in controls.room.pressure, false)
  assert.equal('safeRanges' in controls.room.pressure, false)
  assert.equal(controls.room.power, undefined)
  const gauges = await send(equipment, { type: 'continue' })
  assert.ok(gauges.ok && gauges.room?.pressure?.role === 'equipment')
  assert.equal('valves' in gauges.room.pressure, false)
  await visitConsoles(equipment, control)
  const privateBroadcasts: string[] = []
  control.on('room', (room) => {
    if (room.pressure) privateBroadcasts.push(JSON.stringify(room.pressure))
  })
  const valveRequest: Request = {
    type: 'pressure',
    action: { type: 'valve', valve: 'intake', position: 1 },
    actionId: 'valve-first',
    expectedVersion: 0,
  }
  assert.equal((await send(equipment, valveRequest)).ok, false)
  assert.equal((await send(c, valveRequest)).ok, false)
  for (const invalid of [
    {
      ...valveRequest,
      action: { type: 'valve', valve: 'unknown', position: 1 },
    },
    {
      ...valveRequest,
      action: { type: 'valve', valve: 'intake', position: '1' },
    },
    { ...valveRequest, expectedVersion: '0' },
    { ...valveRequest, actionId: {} },
  ])
    assert.equal((await send(control, invalid as unknown as Request)).ok, false)
  assert.equal(
    (
      await send(control, {
        type: 'pressure',
        action: { type: 'pump' },
        actionId: 'unsafe-pump',
        expectedVersion: 0,
      })
    ).ok,
    false,
  )
  const valveMoved = await send(control, valveRequest)
  assert.ok(valveMoved.ok && valveMoved.room?.pressure?.version === 1)
  const valveRepeated = await send(control, valveRequest)
  assert.ok(valveRepeated.ok && valveRepeated.room?.pressure?.version === 1)
  let pumped: Reply = { ok: false, error: 'Not completed' }
  for (const [index, step] of pressureProcedure.entries()) {
    if (index > 0)
      pumped = await send(control, {
        type: 'pressure',
        action: step,
        actionId: `pressure-${index}`,
        expectedVersion: index,
      })
  }
  assert.ok(pumped.ok && pumped.room?.phase === 'pressure-complete')
  assert.ok(privateBroadcasts.length > 0)
  assert.ok(
    privateBroadcasts.every(
      (value) =>
        !value.includes('readings') &&
        !value.includes('safeRanges') &&
        !value.includes('diagram'),
    ),
  )
  const radio = await send(equipment, {
    type: 'continue',
    target: 'transmitter',
  })
  assert.ok(radio.ok && radio.room?.transmitter?.role === 'equipment')
  assert.equal('chart' in radio.room.transmitter, false)
  assert.equal(radio.room.pressure, undefined)
  const chart = await send(control, { type: 'continue', target: 'transmitter' })
  assert.ok(chart.ok && chart.room?.transmitter?.role === 'control')
  assert.equal('settings' in chart.room.transmitter, false)
  assert.equal(
    (
      await send(equipment, {
        type: 'continue',
        target: 'unknown',
      } as unknown as Request)
    ).ok,
    false,
  )
  await visitConsoles(equipment, control)
  const tune: Request = {
    type: 'transmitter',
    action: {
      type: 'tune',
      settings: { frequencyKHz: 5600, bearing: 'west', code: '7314' },
    },
    actionId: 'radio-tune',
    expectedVersion: 0,
  }
  assert.equal((await send(control, tune)).ok, false)
  assert.equal((await send(c, tune)).ok, false)
  for (const settings of [
    { frequencyKHz: 5601, bearing: 'west', code: '7314' },
    { frequencyKHz: 9000, bearing: 'west', code: '7314' },
    { frequencyKHz: '5600', bearing: 'west', code: '7314' },
    { frequencyKHz: 5600, bearing: 'up', code: '7314' },
    { frequencyKHz: 5600, bearing: 'west', code: 7314 },
    { frequencyKHz: 5600, bearing: 'west', code: '73145' },
    { frequencyKHz: 5600, bearing: 'west', code: '73x4' },
    null,
  ])
    assert.equal(
      (
        await send(equipment, {
          ...tune,
          action: { type: 'tune', settings },
        } as unknown as Request)
      ).ok,
      false,
    )
  const radioBroadcasts: string[] = []
  const chartBroadcasts: string[] = []
  equipment.on('room', (room) => {
    if (room.transmitter) radioBroadcasts.push(JSON.stringify(room.transmitter))
  })
  control.on('room', (room) => {
    if (room.transmitter) chartBroadcasts.push(JSON.stringify(room.transmitter))
  })
  const tuned = await send(equipment, tune)
  assert.ok(tuned.ok && tuned.room?.transmitter?.version === 1)
  const repeatedTune = await send(equipment, tune)
  assert.ok(repeatedTune.ok && repeatedTune.room?.transmitter?.version === 1)
  const sent = await send(equipment, {
    type: 'transmitter',
    action: { type: 'transmit' },
    actionId: 'radio-send',
    expectedVersion: 1,
  })
  assert.ok(sent.ok && sent.room?.phase === 'transmitter')
  for (let stage = 0; stage < 3; stage++) {
    const e = await send(equipment, { type: 'continue', target: 'transmitter' })
    const c = await send(control, { type: 'continue', target: 'transmitter' })
    assert.ok(e.ok && e.room?.transmitter && c.ok && c.room?.transmitter)
    const settings = decodeRadio(e.room.transmitter, c.room.transmitter)
    const t = await send(equipment, {
      type: 'transmitter',
      action: { type: 'tune', settings },
      actionId: `decode-${stage}`,
      expectedVersion: e.room.transmitter.version,
    })
    assert.ok(t.ok && t.room?.transmitter)
    const response = await send(equipment, {
      type: 'transmitter',
      action: { type: 'transmit' },
      actionId: `exchange-${stage}`,
      expectedVersion: t.room.transmitter.version,
    })
    assert.ok(response.ok)
    if (stage === 2) assert.equal(response.room?.phase, 'transmitter-complete')
  }
  await send(control, { type: 'continue', target: 'transmitter' })
  assert.ok(radioBroadcasts.length > 0 && chartBroadcasts.length > 0)
  assert.ok(
    radioBroadcasts.every(
      (value) => !value.includes('chart') && !value.includes('targetService'),
    ),
  )
  assert.ok(
    chartBroadcasts.every(
      (value) => !Object.hasOwn(JSON.parse(value), 'settings'),
    ),
  )
  const hatch = await send(control, { type: 'continue', target: 'hatch' })
  assert.ok(hatch.ok && hatch.room?.hatch?.role === 'control')
  assert.equal('plate' in hatch.room.hatch, false)
  assert.equal('legend' in hatch.room.hatch, false)
  await visitConsoles(equipment, control)
  const runId = hatch.room.runId
  const manual = await send(equipment, { type: 'continue', target: 'hatch' })
  assert.ok(manual.ok && manual.room?.hatch?.role === 'equipment')
  assert.equal(
    (
      await send(equipment, {
        type: 'hatch',
        action: { type: 'submit', code: '4826' },
        actionId: 'denied-code',
        expectedVersion: 0,
      })
    ).ok,
    false,
  )
  for (const request of [
    {
      type: 'hatch',
      action: { type: 'submit', code: 4826 },
      actionId: 'invalid',
      expectedVersion: 0,
    },
    {
      type: 'hatch',
      action: { type: 'submit', code: '48265' },
      actionId: 'invalid',
      expectedVersion: 0,
    },
    {
      type: 'hatch',
      action: { type: 'arm', armed: 'true' },
      actionId: 'invalid',
      expectedVersion: 0,
    },
    {
      type: 'hatch',
      action: { type: 'open' },
      actionId: 'invalid',
      expectedVersion: 0,
    },
    {
      type: 'hatch',
      action: { type: 'release' },
      actionId: 'invalid',
      expectedVersion: 0,
      runId: 5,
    },
    { type: 'replay', ready: 'true', runId },
    { type: 'replay', ready: true, runId: 'bad' },
  ])
    assert.equal((await send(control, request as unknown as Request)).ok, false)
  for (const action of [
    { type: 'deposit', tool: 'drill' },
    { type: 'isolate', switch: 'triangle', on: 'true' },
    { type: 'cut', wire: 'purple' },
    { type: 'tighten', bolt: 'anchor' },
  ]) assert.equal((await send(equipment, { type: 'hatch', action, actionId: 'malformed-tool', expectedVersion: 0, runId } as unknown as Request)).ok, false)
  for (const [version, [role, action]] of repairSteps.entries()) {
    const response = await send(role === 'equipment' ? equipment : control, { type: 'hatch', action, actionId: `repair-${version}`, expectedVersion: version, runId })
    assert.ok(response.ok, response.ok ? '' : response.error)
    if (version === 1) {
      const duplicate = await send(equipment, { type: 'hatch', action, actionId: 'repair-1', expectedVersion: 1, runId })
      assert.ok(duplicate.ok && response.ok && duplicate.room?.revision === response.room?.revision)
      const stolen = await send(control, { type: 'hatch', action: { type: 'deposit', tool: 'wrench' }, actionId: 'steal-tool', expectedVersion: 2, runId })
      assert.equal(stolen.ok, false)
    }
  }
  const hatchBroadcasts: string[] = []
  control.on('room', (room) => {
    if (room.hatch) hatchBroadcasts.push(JSON.stringify(room.hatch))
  })
  await send(control, {
    type: 'hatch',
    action: { type: 'submit', code: '4826' },
    actionId: 'hatch-code',
    expectedVersion: 0 + repairActionCount,
    runId,
  })
  await send(control, {
    type: 'hatch',
    action: { type: 'arm', armed: true },
    actionId: 'control-arm',
    expectedVersion: 1 + repairActionCount,
    runId,
  })
  await send(equipment, {
    type: 'hatch',
    action: { type: 'arm', armed: true },
    actionId: 'equipment-arm',
    expectedVersion: 2 + repairActionCount,
    runId,
  })
  const escaped = await send(control, {
    type: 'hatch',
    action: { type: 'release' },
    actionId: 'release',
    expectedVersion: 3 + repairActionCount,
    runId,
  })
  assert.ok(escaped.ok && escaped.room?.phase === 'escaped')
  assert.ok(escaped.room.timing?.finishedAt !== null)
  assert.ok(
    hatchBroadcasts.length > 0 &&
      hatchBroadcasts.every(
        (value) => !value.includes('plate') && !value.includes('legend'),
      ),
  )
  const replayVote = await send(equipment, {
    type: 'replay',
    ready: true,
    runId,
  })
  assert.ok(replayVote.ok && replayVote.room?.phase === 'escaped')
  const restarted = await send(control, { type: 'replay', ready: true, runId })
  assert.ok(restarted.ok && restarted.room?.phase === 'lobby')
  assert.notEqual(restarted.room.runId, runId)
  await send(equipment, { type: 'ready', ready: true })
  await send(control, { type: 'ready', ready: true })
  await send(control, { type: 'start' })
  assert.equal(
    (
      await send(equipment, {
        type: 'power',
        action: { type: 'breaker', breaker: 'beacon' },
        actionId: 'old-run',
        expectedVersion: 0,
        runId,
      })
    ).ok,
    false,
  )
  assert.equal(
    (
      await send(equipment, {
        type: 'power',
        action: { type: 'breaker', breaker: 'beacon' },
        actionId: 'legacy-run',
        expectedVersion: 0,
      })
    ).ok,
    false,
  )
  await visitConsoles(equipment, control)
  const newMove = await send(equipment, {
    type: 'power',
    action: { type: 'breaker', breaker: 'beacon' },
    actionId: 'new-run',
    expectedVersion: 0,
    runId: restarted.room.runId,
  })
  assert.ok(newMove.ok && newMove.room?.power?.version === 1)
  assert.equal((await send(reconnected, { type: 'leave' })).ok, true)
})
