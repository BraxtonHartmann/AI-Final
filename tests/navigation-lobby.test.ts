import { repairLobby, repairActionCount } from './helpers/hatch.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Lobby } from '../server/lobby.ts'
import { routeToConsole, stationHandoffs } from './helpers/navigation.ts'

test('maze movement enforces ownership, run identity, hold-only gates, reconnect and station access', () => {
  const lobby = new Lobby(
    Date.now,
    true,
    () => 0,
    () => 0,
  )
  const a = lobby.create('a'),
    b = lobby.join('b', a.room.code)
  lobby.role('a', 'equipment')
  lobby.role('b', 'control')
  lobby.ready('a', true)
  lobby.ready('b', true)
  const started = lobby.start('a'),
    run = started.runId
  assert.throws(() => lobby.console('a', true, run), /station/)
  assert.throws(
    () =>
      lobby.power('a', { type: 'breaker', breaker: 'beacon' }, 'early', 0, run),
    /console/,
  )
  assert.throws(
    () => lobby.navigate('outsider', 'right', run, 'denied'),
    /Join/,
  )
  assert.throws(
    () => lobby.navigate('a', 'right', crypto.randomUUID(), 'stale'),
    /run has changed/,
  )
  const moved = lobby.navigate('a', 'right', run, 'move')
  assert.equal(
    lobby.navigate('a', 'right', run, 'move').revision,
    moved.revision,
  )
  assert.throws(
    () => lobby.navigate('a', 'left', run, 'move'),
    /different direction/,
  )
  function walk(socket: string, cell: number) {
    const v = lobby.view(a.room.code, socket)
    for (const d of routeToConsole(v.navigation!, {
      x: cell % 10,
      y: Math.floor(cell / 10),
    }))
      lobby.navigate(socket, d, run, crypto.randomUUID())
  }
  walk('b', 2)
  assert.equal(
    lobby.view(a.room.code, 'a').navigation!.gates.find((g) => g.id === 'blue')!
      .open,
    true,
  )
  walk('b', 12)
  assert.equal(
    lobby.view(a.room.code, 'a').navigation!.gates.find((g) => g.id === 'blue')!
      .open,
    false,
  )
  for (const [role, cell] of stationHandoffs[0])
    walk(role === 'equipment' ? 'a' : 'b', cell)
  lobby.console('a', true, run)
  lobby.console('b', true, run)
  const position = lobby.view(a.room.code, 'a').navigation!.position
  lobby.disconnect('a')
  const resumed = lobby.resume('returned', a.room.code, a.session.token)
  assert.deepEqual(resumed.room.navigation!.position, position)
  lobby.disconnect('b')
  assert.throws(
    () => lobby.navigate('returned', 'left', run, 'paused'),
    /reconnect/,
  )
  lobby.resume('b2', a.room.code, b.session.token)
  const skipped = lobby.skip('returned', 'pressure', run)
  assert.equal(skipped.navigation!.position.open, true)
  assert.equal('cleared' in skipped.navigation!, false)
  assert.throws(
    () => lobby.navigate('returned', 'left', run, 'old'),
    /run has changed/,
  )
})

test('timer starts on entry, finishes on confirmed hatch release, and resets for replay', () => {
  let now = 1000
  const lobby = new Lobby(() => now, true)
  const created = lobby.create('a')
  lobby.join('b', created.room.code)
  lobby.role('a', 'equipment')
  lobby.role('b', 'control')
  assert.equal(lobby.view(created.room.code, 'a').timing, undefined)
  const skipped = lobby.skip('a', 'hatch'), run = skipped.runId
  assert.equal(skipped.timing?.startedAt, 1000)
  repairLobby(lobby, created.room.code, 'a', 'b')
  now = 71000
  lobby.hatch('b', { type: 'submit', code: '4826' }, 'code', 0 + repairActionCount, run)
  lobby.hatch('a', { type: 'arm', armed: true }, 'arm-a', 1 + repairActionCount, run)
  lobby.hatch('b', { type: 'arm', armed: true }, 'arm-b', 2 + repairActionCount, run)
  const released = lobby.hatch('b', { type: 'release' }, 'release', 3 + repairActionCount, run)
  assert.equal(released.phase, 'escaped')
  assert.deepEqual(released.timing, { startedAt: 1000, finishedAt: 71000, elapsedMs: 70000 })
  now = 99000
  assert.equal(lobby.view(created.room.code, 'a').timing?.elapsedMs, 70000)
  assert.deepEqual(lobby.view(created.room.code, 'a').timing, lobby.view(created.room.code, 'b').timing)
  assert.throws(() => lobby.navigate('a', 'left', run, 'after-finish'), /active station/)
  lobby.replay('a', true, run)
  const replay = lobby.replay('b', true, run)
  assert.equal(replay.phase, 'lobby')
  assert.equal(replay.timing, undefined)
  lobby.ready('a', true)
  lobby.ready('b', true)
  const fresh = lobby.start('a')
  assert.equal(fresh.timing?.startedAt, 99000)
  assert.equal(fresh.timing?.finishedAt, null)
  assert.equal(fresh.timing?.elapsedMs, 0)
  now = 101000
  assert.equal(lobby.view(created.room.code, 'a').timing?.elapsedMs, 2000)
})

test('maze lights stay off through partial power and trips, then restore for both players', () => {
  const lobby = new Lobby(
      Date.now,
      true,
      () => 0,
      () => 0,
    ),
    room = lobby.create('a')
  lobby.join('b', room.room.code)
  lobby.role('a', 'equipment')
  lobby.role('b', 'control')
  lobby.ready('a', true)
  lobby.ready('b', true)
  assert.equal(lobby.start('a').navigation!.lightsOn, false)
  const testing = lobby.skip('a', 'power'),
    run = testing.runId
  const wrong = lobby.power(
    'a',
    { type: 'breaker', breaker: 'tide' },
    'wrong',
    0,
    run,
  )
  assert.equal(wrong.navigation!.lightsOn, false)
  lobby.power('a', { type: 'reset' }, 'reset', 1, run)
  const sequence = [
    'beacon',
    'tide',
    'beacon',
    'ring',
    'anchor',
    'tide',
    'diamond',
    'ring',
    'beacon',
    'anchor',
    'square',
    'tide',
  ] as const
  for (const [i, breaker] of sequence.entries()) {
    const snapshot = lobby.power(
      'a',
      { type: 'breaker', breaker },
      `step-${i}`,
      i + 2,
      run,
    )
    assert.equal(snapshot.navigation!.lightsOn, i === sequence.length - 1)
    assert.equal(
      lobby.view(room.room.code, 'b').navigation!.lightsOn,
      i === sequence.length - 1,
    )
  }
  assert.equal(lobby.view(room.room.code, 'a').phase, 'power-complete')
  const next = lobby.skip('a', 'power', run)
  assert.equal(next.navigation!.lightsOn, false)
  assert.equal(
    lobby.skip('a', 'pressure', next.runId).navigation!.lightsOn,
    true,
  )
})
