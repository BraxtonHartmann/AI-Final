import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Lobby } from './helpers/puzzleLobby.ts'
import { powerProcedure } from './helpers/power.ts'

test('elapsed time survives puzzle reset, transition, disconnect and reclaim', () => {
  let now = 5000
  const lobby = new Lobby(() => now, false, () => 0, () => 0)
  const equipment = lobby.create('equipment')
  const control = lobby.join('control', equipment.room.code)
  lobby.role('equipment', 'equipment')
  lobby.role('control', 'control')
  lobby.ready('equipment', true)
  lobby.ready('control', true)
  lobby.start('equipment')
  now = 15000
  lobby.power('equipment', { type: 'reset' }, 'reset', 0)
  assert.equal(lobby.view(equipment.room.code, 'equipment').timing?.startedAt, 5000)
  lobby.disconnect('control')
  now = 25000
  lobby.resume('reconnected', equipment.room.code, control.session.token)
  assert.equal(lobby.view(equipment.room.code, 'reconnected').timing?.elapsedMs, 20000)
  // The fixture requires fresh action versions after reset.
  for (const [index, breaker] of powerProcedure.entries()) {
    lobby.power('equipment', { type: 'breaker', breaker }, `step-${index}`, index + 1)
  }
  now = 35000
  const next = lobby.continue('reconnected')
  assert.equal(next.timing?.startedAt, 5000)
  assert.equal(next.timing?.elapsedMs, 30000)
})
