import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  initialTransmitter,
  applyTransmitterAction as act,
  transmitterView as view,
  nextTransmitterConfiguration,
} from '../server/transmitter.ts'

test('all relay variants require three exchanges and preserve checkpoints on errors/reset', () => {
  for (let configuration = 0; configuration < 6; configuration++) {
    let state = initialTransmitter(configuration)
    const initial = state
    for (let stage = 0; stage < 3; stage++) {
      const equipment = view(state, 'equipment')
      const control = view(state, 'control')
      assert.ok(equipment.role === 'equipment' && control.role === 'control')
      const relay = control.chart.find(
        (row) => row.service === equipment.beacon,
      )!
      const code =
        stage === 0
          ? ''
          : control.order
              .map(
                (index) =>
                  (control.legend.find(
                    (entry) => entry.symbol === equipment.message[index],
                  )!.digit +
                    control.shift) %
                  10,
              )
              .join('')
      for (const settings of [
        {
          ...relay.settings,
          code,
          frequencyKHz: relay.settings.frequencyKHz + 10,
        },
        {
          ...relay.settings,
          code,
          bearing:
            relay.settings.bearing === 'north'
              ? ('south' as const)
              : ('north' as const),
        },
        ...(stage === 0
          ? []
          : [
              {
                ...relay.settings,
                code: String((Number(code) + 1) % 10000).padStart(4, '0'),
              },
            ]),
      ]) {
        const incorrect = act(act(state, { type: 'tune', settings }), {
          type: 'transmit',
        })
        assert.equal(incorrect.status, 'unanswered')
        assert.equal(incorrect.stage, stage)
        assert.deepEqual(incorrect.checkpoint, state.checkpoint)
      }
      const failed = act(state, { type: 'transmit' })
      assert.equal(failed.stage, stage)
      assert.equal(failed.status, 'unanswered')
      const reset = act(failed, { type: 'reset' })
      assert.equal(reset.stage, stage)
      assert.equal(reset.configuration, configuration)
      assert.deepEqual(reset.settings, state.checkpoint)
      state = act(state, {
        type: 'tune',
        settings: { ...relay.settings, code },
      })
      state = act(state, { type: 'transmit' })
      assert.equal(state.status, stage === 2 ? 'sent' : 'active')
      if (stage < 2) assert.equal(state.stage, stage + 1)
    }
    assert.equal(initial.stage, 0)
    assert.throws(() => act(state, { type: 'reset' }), /acknowledged/)
  }
})

test('private decoding material is split and random selection avoids previous variant', () => {
  for (let index = 0; index < 6; index++) {
    const state = initialTransmitter(index)
    const equipment = view(state, 'equipment')
    const control = view(state, 'control')
    assert.equal('legend' in equipment, false)
    assert.equal('chart' in equipment, false)
    assert.equal('settings' in control, false)
    assert.equal('message' in control, false)
    assert.equal('configuration' in control, false)
    assert.notEqual(nextTransmitterConfiguration(index), index)
  }
})
