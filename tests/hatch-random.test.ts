import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Lobby } from '../server/lobby.ts'
import { nextHatchConfiguration, initialHatch, applyHatchAction, hatchView } from '../server/hatch.ts'
import { repairLobby, repairSteps } from './helpers/hatch.ts'

test('hatch selection avoids the previous variant and stays stable on reset and reconnect', () => {
  for (let previous = -1; previous < 6; previous++) {
    for (let attempt = 0; attempt < 20; attempt++) {
      const next = nextHatchConfiguration(previous)
      assert.ok(Number.isInteger(next) && next >= 0 && next < 6)
      assert.notEqual(next, previous)
      if (previous >= 0) {
        const opened = (configuration: number) => repairSteps.slice(0, 4).reduce((state, [role, action]) => applyHatchAction(state, action, role), initialHatch(configuration))
        for (const role of ['equipment', 'control'] as const) {
          const before = hatchView(opened(previous), role).guide!, after = hatchView(opened(next), role).guide!
          assert.notDeepEqual(after.switches, before.switches)
          assert.notEqual(after.wire, before.wire)
          assert.notEqual(after.bolt, before.bolt)
        }
      }
    }
  }
  const calls: number[] = []
  const lobby = new Lobby(Date.now, true, () => 0, () => 0, previous => {
    calls.push(previous)
    return (previous + 1) % 6
  })
  const created = lobby.create('a')
  const joined = lobby.join('b', created.room.code)
  lobby.role('a', 'equipment')
  lobby.role('b', 'control')
  lobby.ready('a', true)
  lobby.ready('b', true)
  lobby.start('a')
  assert.deepEqual(calls, [-1, 0])
  lobby.skip('a', 'hatch', lobby.view(created.room.code).runId)
  assert.deepEqual(calls, [-1, 0, 1])
  const act = (socket: string, action: Parameters<Lobby['hatch']>[1]) => {
    const view = lobby.view(created.room.code, socket)
    return lobby.hatch(socket, action, crypto.randomUUID(), view.hatch!.version, view.runId)
  }
  for (const [role, action] of repairSteps.slice(0, 4)) act(role === 'equipment' ? 'a' : 'b', action)
  const guide = lobby.view(created.room.code, 'a').hatch!.guide
  act('b', { type: 'reset' })
  act('a', { type: 'reset-repair' })
  lobby.disconnect('b')
  lobby.resume('b-returned', created.room.code, joined.session.token)
  assert.deepEqual(lobby.view(created.room.code, 'a').hatch!.guide, guide)
  assert.deepEqual(calls, [-1, 0, 1])
  // A fresh testing run restores tools and selects a new variant, then replay does too.
  lobby.skip('a', 'hatch', lobby.view(created.room.code).runId)
  assert.deepEqual(calls, [-1, 0, 1, 2])
  repairLobby(lobby, created.room.code, 'a', 'b-returned')
  act('b-returned', { type: 'submit', code: '4826' })
  act('a', { type: 'arm', armed: true })
  act('b-returned', { type: 'arm', armed: true })
  const finished = act('b-returned', { type: 'release' })
  lobby.replay('a', true, finished.runId)
  lobby.replay('b-returned', true, finished.runId)
  assert.deepEqual(calls, [-1, 0, 1, 2])
  lobby.ready('a', true)
  lobby.ready('b-returned', true)
  lobby.start('a')
  assert.deepEqual(calls, [-1, 0, 1, 2, 3])
})
