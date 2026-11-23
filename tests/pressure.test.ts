import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  initialPressure,
  applyPressureAction,
  pressureReadings,
  pressureView,
  completedPressure,
  nextPressureConfiguration,
} from '../server/pressure.ts'
import { valves } from '../shared/protocol.ts'

const positions = [1, 0, 2, 0, 2, 1] as const
const outer = [2, 1, 0, 2, 0, 1] as const

test('three chambers require a safe pump action in each of two stages', () => {
  let state = initialPressure(0)
  assert.equal(pressureReadings(state).length, 3)
  assert.throws(() => applyPressureAction(state, { type: 'pump' }), /safe/)
  for (const [index, valve] of valves.entries())
    state = applyPressureAction(state, {
      type: 'valve',
      valve: valve.id,
      position: positions[index],
    })
  assert.deepEqual(pressureReadings(state), [50, 50, 50])
  state = applyPressureAction(state, { type: 'pump' })
  assert.equal(state.stage, 1)
  assert.equal(state.status, 'active')
  assert.throws(() => applyPressureAction(state, { type: 'pump' }), /safe/)
  for (const [index, valve] of valves.entries())
    state = applyPressureAction(state, {
      type: 'valve',
      valve: valve.id,
      position: outer[index],
    })
  assert.deepEqual(pressureReadings(state), [52, 57, 54])
  assert.equal(applyPressureAction(state, { type: 'pump' }).status, 'drained')
})

test('all six configurations and 729 valve settings per stage are bounded and have a solution', () => {
  const starts = new Set<string>()
  for (let configuration = 0; configuration < 6; configuration++) {
    const initial = initialPressure(configuration)
    starts.add(
      JSON.stringify({
        readings: pressureReadings(initial),
        valves: initial.valves,
      }),
    )
    assert.throws(() => applyPressureAction(initial, { type: 'pump' }), /safe/)
    const completed = completedPressure(configuration)
    assert.equal(completed.status, 'drained')
    for (const stage of [0, 1] as const) {
      let solutions = 0
      for (let combination = 0; combination < 729; combination++) {
        let value = combination
        const state = { ...initial, stage, valves: { ...initial.valves } }
        for (const valve of valves) {
          state.valves[valve.id] = (value % 3) as 0 | 1 | 2
          value = Math.floor(value / 3)
        }
        for (const reading of pressureReadings(state))
          assert.ok(reading >= 0 && reading <= 100)
        const view = pressureView(state, 'equipment')
        assert.ok(view.role === 'equipment')
        if (
          view.readings.every(
            (reading, index) =>
              reading >= view.safeRanges[index][0] &&
              reading <= view.safeRanges[index][1],
          )
        )
          solutions++
      }
      assert.ok(solutions > 0)
    }
    const reset = applyPressureAction(initial, { type: 'reset' })
    assert.deepEqual(reset.valves, initial.valves)
    assert.equal(reset.configuration, configuration)
    assert.notEqual(nextPressureConfiguration(configuration), configuration)
  }
  assert.equal(starts.size, 6)
})

test('second-stage reset preserves the first-stage checkpoint and private views', () => {
  let state = initialPressure(0)
  for (const [index, valve] of valves.entries())
    state = applyPressureAction(state, {
      type: 'valve',
      valve: valve.id,
      position: positions[index],
    })
  state = applyPressureAction(state, { type: 'pump' })
  const checkpoint = { ...state.valves }
  state = applyPressureAction(state, {
    type: 'valve',
    valve: 'intake',
    position: 2,
  })
  state = applyPressureAction(state, { type: 'reset' })
  assert.equal(state.stage, 1)
  assert.deepEqual(state.valves, checkpoint)
  const control = pressureView(state, 'control')
  const equipment = pressureView(state, 'equipment')
  assert.ok(
    control.role === 'control' &&
      !('readings' in control) &&
      !('diagram' in control) &&
      !('safeRanges' in control),
  )
  assert.ok(equipment.role === 'equipment' && !('valves' in equipment))
  assert.equal(equipment.diagram.length, 6)
  assert.equal('configuration' in equipment, false)
  assert.equal('checkpoint' in control, false)
})
