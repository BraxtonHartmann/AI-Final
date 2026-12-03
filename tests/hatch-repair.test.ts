import assert from 'node:assert/strict'
import { test } from 'node:test'
import { initialHatch, applyHatchAction, hatchView } from '../server/hatch.ts'
import { repairSteps } from './helpers/hatch.ts'

test('both repair stages require real tool exchanges before code authorization', () => {
  let state = initialHatch()
  assert.throws(() => applyHatchAction(state, { type: 'submit', code: '4826' }, 'control'), /repair/i)
  assert.throws(() => applyHatchAction(state, { type: 'open-panel' }, 'control'), /screwdriver/i)
  for (const [role, action] of repairSteps) state = applyHatchAction(state, action, role)
  assert.equal(state.repairStage, 2)
  assert.equal(state.tools.wrench, 'control')
  assert.equal(state.box, null)
  assert.equal(applyHatchAction(state, { type: 'submit', code: '4826' }, 'control').status, 'authorized')
  const reset = applyHatchAction(state, { type: 'reset' }, 'control')
  assert.equal(reset.repairStage, 2)
})

test('box ownership, wrong wires, local recovery, and private instructions are enforced', () => {
  let state = initialHatch()
  assert.throws(() => applyHatchAction(state, { type: 'deposit', tool: 'cutters' }, 'equipment'), /own/i)
  state = applyHatchAction(state, { type: 'deposit', tool: 'screwdriver' }, 'equipment')
  assert.throws(() => applyHatchAction(state, { type: 'deposit', tool: 'wrench' }, 'equipment'), /box/i)
  state = applyHatchAction(state, { type: 'collect' }, 'control')
  assert.throws(() => applyHatchAction(state, { type: 'collect' }, 'equipment'), /empty/i)
  // A complete independent solution exposes only the partner's repair rules.
  state = initialHatch()
  for (const [role, action] of repairSteps.slice(0, 8)) state = applyHatchAction(state, action, role)
  state = applyHatchAction(state, { type: 'cut', wire: 'red' }, 'equipment')
  assert.equal(state.repairs.equipment.tripped, true)
  assert.equal(state.tools.cutters, 'equipment')
  state = applyHatchAction(state, { type: 'reset-repair' }, 'equipment')
  assert.equal(state.repairs.equipment.open, true)
  assert.equal(state.repairs.control.open, true)
  assert.equal(state.repairs.equipment.tripped, false)
  state = applyHatchAction(state, { type: 'isolate', switch: 'triangle', on: true }, 'equipment')
  state = applyHatchAction(state, { type: 'isolate', switch: 'ring', on: true }, 'equipment')
  state = applyHatchAction(state, { type: 'cut', wire: 'blue' }, 'equipment')
  state = applyHatchAction(state, { type: 'tighten', bolt: 'ring' }, 'equipment')
  assert.equal(state.repairs.equipment.tripped, true)
  state = applyHatchAction(state, { type: 'reset-repair' }, 'equipment')
  assert.equal(state.repairs.equipment.cut, true)
  for (const [role, action] of repairSteps.slice(9)) state = applyHatchAction(state, action, role)
  assert.equal(state.repairStage, 2)
  // Inspect an unfinished run to ensure the final code has not been exposed early.
  const own = hatchView(initialHatch(), 'equipment')
  assert.equal(hatchView(state, 'equipment').guide?.wire, 'yellow')
  assert.equal('repairs' in own, false)
  assert.equal('plate' in own, false)
})

test('all six hatch variants vary targets, reject incorrect repairs, and keep their configuration private', () => {
  const expected = [
    [['101', 'blue', 'wave'], ['010', 'yellow', 'triangle']],
    [['110', 'yellow', 'ring'], ['001', 'red', 'wave']],
    [['011', 'red', 'triangle'], ['100', 'blue', 'ring']],
    [['100', 'yellow', 'triangle'], ['011', 'red', 'ring']],
    [['010', 'red', 'ring'], ['101', 'blue', 'wave']],
    [['001', 'blue', 'wave'], ['110', 'yellow', 'triangle']],
  ]
  const signatures = new Set<string>()
  for (let configuration = 0; configuration < 6; configuration++) {
    let state = initialHatch(configuration)
    for (const [role, action] of repairSteps.slice(0, 6)) state = applyHatchAction(state, action, role)
    signatures.add(JSON.stringify(['equipment', 'control'].map(role => hatchView(state, role as 'equipment' | 'control').guide)))
    for (const [index, role] of (['equipment', 'control'] as const).entries()) {
      const reader = role === 'equipment' ? 'control' : 'equipment'
      const guide = hatchView(state, reader).guide!
      const [bits, wire, bolt] = expected[configuration][index]
      assert.equal(['triangle', 'wave', 'ring'].map(key => guide.switches[key as keyof typeof guide.switches] ? '1' : '0').join(''), bits)
      assert.equal(guide.wire, wire)
      assert.equal(guide.bolt, bolt)
      assert.equal('configuration' in hatchView(state, role), false)
      for (const [position, mark] of (['triangle', 'wave', 'ring'] as const).entries()) {
        if (bits[position] === '1') state = applyHatchAction(state, { type: 'isolate', switch: mark, on: true }, role)
      }
      const wrong = wire === 'red' ? 'blue' : 'red'
      assert.equal(applyHatchAction(state, { type: 'cut', wire: wrong }, role).repairs[role].tripped, true)
      state = applyHatchAction(state, { type: 'cut', wire: guide.wire }, role)
      if (role === 'equipment') {
        state = applyHatchAction(state, { type: 'deposit', tool: 'cutters' }, role)
        state = applyHatchAction(state, { type: 'collect' }, 'control')
      }
    }
    for (const role of ['equipment', 'control'] as const) {
      const guide = hatchView(state, role === 'equipment' ? 'control' : 'equipment').guide!
      const wrong = guide.bolt === 'triangle' ? 'ring' : 'triangle'
      assert.equal(applyHatchAction(state, { type: 'tighten', bolt: wrong }, role).repairs[role].tripped, true)
      state = applyHatchAction(state, { type: 'tighten', bolt: guide.bolt }, role)
      if (role === 'equipment') {
        state = applyHatchAction(state, { type: 'deposit', tool: 'wrench' }, role)
        state = applyHatchAction(state, { type: 'collect' }, 'control')
      }
    }
    assert.equal(state.repairStage, 2)
    assert.equal(applyHatchAction(state, { type: 'reset' }, 'control').configuration, configuration)
  }
  assert.equal(signatures.size, 6)
})
