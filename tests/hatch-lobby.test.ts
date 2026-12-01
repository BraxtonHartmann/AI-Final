import { repairLobby, repairActionCount } from './helpers/hatch.ts'
import { contactRescue } from './helpers/transmitter.ts'
import { drainAirlock } from './helpers/pressure.ts'
import { restorePower } from './helpers/power.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Lobby } from './helpers/puzzleLobby.ts'

function crew() {
  const lobby = new Lobby(
    Date.now,
    false,
    () => 0,
    () => 0,
  )
  const equipment = lobby.create('equipment')
  const control = lobby.join('control', equipment.room.code)
  lobby.role('equipment', 'equipment')
  lobby.role('control', 'control')
  lobby.ready('equipment', true)
  lobby.ready('control', true)
  lobby.start('equipment')
  return { lobby, equipment, control }
}

function reachHatch(lobby: Lobby) {
  restorePower(lobby)
  lobby.continue('control')
  drainAirlock(lobby)
  lobby.continue('equipment', 'transmitter')
  contactRescue(lobby, lobby.continue('equipment', 'transmitter').code)
  const view = lobby.continue('control', 'hatch')
  repairLobby(lobby, view.code)
  return lobby.view(view.code, 'control')
}

function escape(lobby: Lobby) {
  lobby.hatch('control', { type: 'submit', code: '4826' }, 'code', 0 + repairActionCount)
  lobby.hatch('control', { type: 'arm', armed: true }, 'arm-control', 1 + repairActionCount)
  lobby.hatch('equipment', { type: 'arm', armed: true }, 'arm-equipment', 2 + repairActionCount)
  return lobby.hatch('control', { type: 'release' }, 'release', 3 + repairActionCount)
}

test('hatch is gated behind rescue and protects the equipment manual', () => {
  const { lobby, equipment } = crew()
  assert.throws(() => lobby.continue('control', 'hatch'), /acknowledgment/)
  assert.throws(
    () => lobby.hatch('control', { type: 'release' }, 'early', 0),
    /not active/,
  )
  const current = reachHatch(lobby)
  assert.equal(current.phase, 'hatch')
  assert.equal(current.transmitter, undefined)
  assert.ok(
    current.hatch?.role === 'control' &&
      !('plate' in current.hatch) &&
      !('legend' in current.hatch),
  )
  assert.equal(lobby.view(equipment.room.code).hatch, undefined)
  assert.equal(
    lobby.view(equipment.room.code, 'equipment').hatch?.role,
    'equipment',
  )
  assert.equal(lobby.continue('equipment').phase, 'hatch')
  assert.throws(
    () =>
      lobby.hatch('equipment', { type: 'submit', code: '4826' }, 'denied', 0 + repairActionCount),
    /Only/,
  )
  assert.throws(() => lobby.replay('control', true, current.runId), /Finish/)
})

test('reconnect withdraws arming, actions deduplicate, and stale concurrent arms can retry', () => {
  const { lobby, equipment, control } = crew()
  reachHatch(lobby)
  const code = lobby.hatch(
    'control',
    { type: 'submit', code: '4826' },
    'code', 0 + repairActionCount,
  )
  assert.equal(
    lobby.hatch('control', { type: 'submit', code: '4826' }, 'code', 0 + repairActionCount)
      .revision,
    code.revision,
  )
  assert.throws(
    () => lobby.hatch('control', { type: 'reset' }, 'code', 0 + repairActionCount),
    /different/,
  )
  lobby.hatch('equipment', { type: 'arm', armed: true }, 'equipment-arm', 1 + repairActionCount)
  assert.throws(
    () => lobby.hatch('control', { type: 'arm', armed: true }, 'stale-arm', 1 + repairActionCount),
    /changed/,
  )
  lobby.hatch('control', { type: 'arm', armed: true }, 'control-arm', 2 + repairActionCount)
  // Reclaiming an active seat also withdraws its armed state.
  const restored = lobby.resume(
    'equipment-returned',
    equipment.room.code,
    equipment.session.token,
  )
  assert.equal(restored.room.hatch?.armed.equipment, false)
  assert.equal(restored.room.hatch?.armed.control, true)
  assert.throws(
    () => lobby.hatch('control', { type: 'release' }, 'blocked', 4 + repairActionCount),
    /Both/,
  )
  lobby.disconnect('control')
  assert.throws(
    () =>
      lobby.hatch(
        'equipment-returned',
        { type: 'arm', armed: true },
        'paused', 5 + repairActionCount,
      ),
    /reconnect/,
  )
  const controlReturn = lobby.resume(
    'control-returned',
    control.room.code,
    control.session.token,
  )
  assert.deepEqual(controlReturn.room.hatch?.armed, {
    equipment: false,
    control: false,
  })
  lobby.hatch(
    'equipment-returned',
    { type: 'arm', armed: true },
    'rearm-equipment', 5 + repairActionCount,
  )
  lobby.hatch(
    'control-returned',
    { type: 'arm', armed: true },
    'rearm-control', 6 + repairActionCount,
  )
  const released = lobby.hatch(
    'control-returned',
    { type: 'release' },
    'release', 7 + repairActionCount,
  )
  assert.equal(released.phase, 'escaped')
  assert.equal(
    lobby.hatch('control-returned', { type: 'release' }, 'release', 7 + repairActionCount).revision,
    released.revision,
  )
})

test('replay requires both votes, permits cancellation, and isolates the new run from old commands', () => {
  const { lobby, equipment } = crew()
  reachHatch(lobby)
  const escaped = escape(lobby)
  const runId = escaped.runId
  assert.equal(lobby.replay('equipment', true, runId).phase, 'escaped')
  assert.equal(lobby.replay('equipment', false, runId).replay?.equipment, false)
  lobby.replay('equipment', true, runId)
  const restored = lobby.resume(
    'equipment-returned',
    equipment.room.code,
    equipment.session.token,
  )
  assert.equal(restored.room.replay?.equipment, false)
  lobby.replay('equipment-returned', true, runId)
  const restarted = lobby.replay('control', true, runId)
  assert.equal(restarted.phase, 'lobby')
  assert.notEqual(restarted.runId, runId)
  assert.equal(restarted.hatch, undefined)
  assert.ok(restarted.players.every((player) => !player.ready && player.role))
  assert.throws(() => lobby.replay('control', true, runId), /run has changed/)
  lobby.ready('equipment-returned', true)
  lobby.ready('control', true)
  lobby.start('control')
  assert.throws(
    () =>
      lobby.power(
        'equipment-returned',
        { type: 'breaker', breaker: 'beacon' },
        'old-late',
        0,
        runId,
      ),
    /run has changed/,
  )
  assert.throws(
    () =>
      lobby.power(
        'equipment-returned',
        { type: 'breaker', breaker: 'beacon' },
        'legacy-late',
        0,
      ),
    /run has changed/,
  )
  assert.equal(
    lobby.power(
      'equipment-returned',
      { type: 'breaker', breaker: 'beacon' },
      'new',
      0,
      restarted.runId,
    ).power?.version,
    1,
  )
  assert.throws(
    () => lobby.continue('control', 'hatch', runId),
    /run has changed/,
  )
})

test('returning to the lobby after a player leaves also invalidates the ended run', () => {
  const { lobby, equipment } = crew()
  const oldRunId = lobby.view(equipment.room.code).runId
  lobby.leave('control')
  const nextRunId = lobby.view(equipment.room.code).runId
  assert.notEqual(nextRunId, oldRunId)
  lobby.join('new-control', equipment.room.code)
  lobby.role('new-control', 'control')
  lobby.ready('equipment', true)
  lobby.ready('new-control', true)
  lobby.start('equipment')
  assert.throws(
    () =>
      lobby.power(
        'equipment',
        { type: 'breaker', breaker: 'beacon' },
        'old',
        0,
        oldRunId,
      ),
    /run has changed/,
  )
  assert.equal(
    lobby.power(
      'equipment',
      { type: 'breaker', breaker: 'beacon' },
      'current',
      0,
      nextRunId,
    ).power?.version,
    1,
  )
})
