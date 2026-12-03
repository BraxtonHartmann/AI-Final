import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isRoutineMovementBlock } from '../src/navigationFeedback.ts'

test('routine movement blocks are silent while actionable errors remain visible', () => {
  for (const message of [
    'A maze wall blocks that route.',
    ...['Blue', 'Red', 'Green', 'Gold', 'Purple', 'Cyan', 'Pink', 'Orange'].map(color => `${color} gate closed. Ask your partner to hold the ${color.toLowerCase()} pressure plate.`),
    ...['Restore power', 'Drain the airlock', 'Contact rescue', 'Release the hatch'].map(action => `${action} to unlock this passage.`),
  ]) assert.equal(isRoutineMovementBlock(message), true, message)
  for (const message of ['Wait for your partner to reconnect.', 'Room unavailable or expired. Check the code or create a new room.', 'This run has changed. Refresh to use the current room state.', 'Too many requests.', 'Unexpected server error.', 'Code rejected.', 'Stand on your current objective station before opening the panel.']) {
    assert.equal(isRoutineMovementBlock(message), false, message)
  }
})
