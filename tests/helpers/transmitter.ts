import type { RadioSettings, TransmitterView } from '../../shared/protocol.ts'
import type { Lobby } from '../../server/lobby.ts'
export function decodeRadio(
  equipment: TransmitterView,
  control: TransmitterView,
): RadioSettings {
  if (equipment.role !== 'equipment' || control.role !== 'control')
    throw new Error('Both private views required')
  const relay = control.chart.find((row) => row.service === equipment.beacon)!
  const translated = equipment.message.map(
    (symbol) => control.legend.find((entry) => entry.symbol === symbol)!.digit,
  )
  return {
    ...relay.settings,
    code:
      equipment.stage === 0
        ? ''
        : control.order
            .map((index) => String((translated[index] + control.shift) % 10))
            .join(''),
  }
}
export function contactRescue(
  lobby: Lobby,
  room: string,
  equipment = 'equipment',
  control = 'control',
) {
  for (let stage = 0; stage < 3; stage++) {
    const snapshot = lobby.view(room, equipment)
    const radio = snapshot.transmitter!
    if (radio.status === 'sent') return snapshot
    const settings = decodeRadio(radio, lobby.view(room, control).transmitter!)
    const tuned = lobby.transmitter(
      equipment,
      { type: 'tune', settings },
      `contact-tune-${stage}`,
      radio.version,
      snapshot.runId,
    )
    lobby.transmitter(
      equipment,
      { type: 'transmit' },
      `contact-send-${stage}`,
      tuned.transmitter!.version,
      snapshot.runId,
    )
  }
  return lobby.view(room, equipment)
}
