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

test('hatch release requires both players to walk to their exits before replay', () => {
  const lobby = new Lobby(Date.now, true),
    created = lobby.create('a')
  lobby.join('b', created.room.code)
  lobby.role('a', 'equipment')
  lobby.role('b', 'control')
  const skipped = lobby.skip('a', 'hatch'),
    run = skipped.runId
  lobby.hatch('b', { type: 'submit', code: '4826' }, 'code', 0, run)
  lobby.hatch('a', { type: 'arm', armed: true }, 'arm-a', 1, run)
  lobby.hatch('b', { type: 'arm', armed: true }, 'arm-b', 2, run)
  const released = lobby.hatch('b', { type: 'release' }, 'release', 3, run)
  assert.equal(released.phase, 'evacuating')
  assert.throws(() => lobby.replay('a', true, run), /Finish/)
  assert.throws(() => lobby.console('a', true, run), /Hatch released/)
  lobby.navigate('a', 'left', run, 'to-h9')
  const first = lobby.navigate('a', 'down', run, 'exit-a')
  assert.equal(first.phase, 'evacuating')
  assert.equal(first.navigation!.atExit, true)
  assert.equal(first.navigation!.partnerAtExit, false)
  const both = lobby.navigate('b', 'down', run, 'exit-b')
  assert.equal(both.phase, 'escaped')
  assert.throws(
    () => lobby.navigate('b', 'up', run, 'leave-exit'),
    /active station/,
  )
  lobby.replay('a', true, run)
  const replay = lobby.replay('b', true, run)
  assert.equal(replay.phase, 'lobby')
  assert.notEqual(replay.runId, run)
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
