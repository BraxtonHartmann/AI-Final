import { useEffect, useRef, useState } from 'react'
import { antennaBearings } from '../shared/protocol'
import type {
  RadioSettings,
  Request,
  TransmitterAction,
  TransmitterView,
} from '../shared/protocol'

function Dial({
  label,
  step,
  value,
  disabled,
  change: changeFrequency,
}: {
  label: string
  step: number
  value: number
  disabled: boolean
  change: (amount: number) => void
}) {
  const drag = useRef<{ angle: number; remainder: number } | null>(null)
  const pointerAngle = (element: HTMLDivElement, x: number, y: number) => {
    const box = element.getBoundingClientRect()
    const dx = x - box.left - box.width / 2
    const dy = y - box.top - box.height / 2
    return Math.hypot(dx, dy) < 10 ? null : Math.atan2(dy, dx) * 180 / Math.PI
  }
  const [rotation, setRotation] = useState(0)
  const change = (amount: number) => {
    const next = Math.min(8000, Math.max(4000, value + amount))
    setRotation((current) => current + ((next - value) / step) * 30)
    changeFrequency(amount)
  }
  return (
    <div className="radio-dial-control">
      <p>
        {label} · {step} kHz
      </p>
      <div
        className="radio-dial"
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-valuemin={4000}
        aria-valuemax={8000}
        aria-valuenow={value}
        aria-valuetext={`${(value / 1000).toFixed(2)} MHz`}
        aria-disabled={disabled}
        onKeyDown={(event) => {
          if (
            !disabled &&
            ['ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown'].includes(
              event.key,
            )
          ) {
            event.preventDefault()
            change(['ArrowRight', 'ArrowUp'].includes(event.key) ? step : -step)
          }
        }}
        onPointerDown={(event) => {
          if (disabled) return
          event.currentTarget.setPointerCapture(event.pointerId)
          const angle = pointerAngle(event.currentTarget, event.clientX, event.clientY)
          drag.current = angle === null ? null : { angle, remainder: 0 }
          event.currentTarget.focus({ preventScroll: true })
        }}
        onPointerMove={(event) => {
          if (disabled || drag.current === null) return
          const angle = pointerAngle(event.currentTarget, event.clientX, event.clientY)
          if (angle === null) return
          const delta = ((angle - drag.current.angle + 540) % 360) - 180
          drag.current.angle = angle
          drag.current.remainder += delta
          const turns = Math.trunc((drag.current.remainder + Math.sign(drag.current.remainder) * 0.001) / 30)
          if (turns) {
            change(turns * step)
            drag.current.remainder -= turns * 30
          }
        }}
        onPointerUp={() => {
          drag.current = null
        }}
        onLostPointerCapture={() => {
          drag.current = null
        }}
        onPointerCancel={() => {
          drag.current = null
        }}
      >
        <span
          style={{ transform: `rotate(${rotation}deg)` }}
        />
      </div>
      <div className="dial-buttons">
        <button
          type="button"
          className="secondary"
          disabled={disabled || value <= 4000}
          aria-label={`Decrease ${label}`}
          onClick={() => change(-step)}
        >
          −
        </button>
        <button
          type="button"
          className="secondary"
          disabled={disabled || value >= 8000}
          aria-label={`Increase ${label}`}
          onClick={() => change(step)}
        >
          +
        </button>
      </div>
      <small>Drag around the knob or use arrow keys.</small>
    </div>
  )
}
function Radio({
  view,
  locked,
  act,
}: {
  view: Extract<TransmitterView, { role: 'equipment' }>
  locked: boolean
  act: (action: TransmitterAction) => void
}) {
  const [settings, setSettings] = useState<RadioSettings>(view.settings)
  const [savedVersion, setSavedVersion] = useState(view.version)
  if (savedVersion !== view.version) {
    setSavedVersion(view.version)
    setSettings(view.settings)
  }
  const change = (amount: number) =>
    setSettings((current) => ({
      ...current,
      frequencyKHz: Math.min(
        8000,
        Math.max(4000, current.frequencyKHz + amount),
      ),
    }))
  return (
    <>
      <section className="panel-instructions">
        <h4>Transmitter panel</h4>
        <p>
          Report your beacon and received symbols to your partner. Dial their
          frequency, point the antenna, and exchange packets. Apply saves the
          settings before transmission.
        </p>
        <p>
          Beacon identifier:{' '}
          <strong className="beacon-id">{view.beacon}</strong>
        </p>
      </section>
      {view.stage > 0 && (
        <section className="received-packet" aria-label="Received message">
          <h4>{view.stage === 1 ? 'Relay challenge' : 'Rescue reply'}</h4>
          <p className="packet-symbols">{view.message.join(' ')}</p>
          <p>Read left to right. Your partner has the key and packet rules.</p>
        </section>
      )}
      <form
        className="radio-controls"
        onSubmit={(event) => {
          event.preventDefault()
          act({ type: 'tune', settings })
        }}
      >
        <output className="frequency-display" aria-label="Frequency">
          {(settings.frequencyKHz / 1000).toFixed(2)} MHz
        </output>
        <div className="radio-dials">
          {[100, 10].map((step) => (
            <Dial
              key={step}
              label={step === 100 ? 'Coarse dial' : 'Fine dial'}
              step={step}
              value={settings.frequencyKHz}
              disabled={locked}
              change={change}
            />
          ))}
        </div>
        <div className="radio-fields">
          <div>
            <label htmlFor="radio-bearing">Antenna direction</label>
            <select
              id="radio-bearing"
              value={settings.bearing}
              disabled={locked}
              onChange={(event) =>
                setSettings({
                  ...settings,
                  bearing: event.target.value as RadioSettings['bearing'],
                })
              }
            >
              {antennaBearings.map((bearing) => (
                <option key={bearing}>{bearing}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="radio-code">Signal code</label>
            <input
              id="radio-code"
              value={settings.code}
              onChange={(event) =>
                setSettings({ ...settings, code: event.target.value })
              }
              inputMode="numeric"
              autoComplete="off"
              maxLength={4}
              pattern="[0-9]{4}"
              required={view.stage > 0}
              disabled={locked}
              aria-describedby="radio-code-help"
            />
          </div>
        </div>
        <p id="radio-code-help">
          {view.stage === 0
            ? 'Leave code empty when locating the relay.'
            : 'Enter the decoded four-digit packet, including leading zeroes.'}
        </p>
        <button className="secondary" disabled={locked}>
          Apply settings
        </button>
      </form>
      <div className="applied-radio" aria-label="Applied radio settings">
        Applied: {(view.settings.frequencyKHz / 1000).toFixed(2)} MHz ·{' '}
        {view.settings.bearing} · {view.settings.code || 'No code'}
      </div>
      <div className="pressure-actions">
        <button
          className="secondary"
          disabled={locked}
          onClick={() => act({ type: 'reset' })}
        >
          Reset stage
        </button>
        <button
          className="primary transmit-button"
          disabled={locked}
          onClick={() => act({ type: 'transmit' })}
        >
          {
            [
              'Locate relay',
              'Send decoded challenge',
              'Transmit distress packet',
            ][view.stage]
          }
        </button>
      </div>
    </>
  )
}
export function TransmitterPanel({
  transmitter,
  disabled,
  partnerConnected,
  send,
}: {
  transmitter: TransmitterView
  disabled: boolean
  partnerConnected: boolean
  send: (request: Request) => Promise<void>
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
  }, [])
  const sent = transmitter.status === 'sent'
  const locked = disabled || !partnerConnected || sent
  function act(action: TransmitterAction) {
    void send({
      type: 'transmitter',
      action,
      actionId: crypto.randomUUID(),
      expectedVersion: transmitter.version,
    })
  }
  return (
    <div className="power-puzzle transmitter-puzzle">
      <div className="puzzle-heading">
        <div>
          <p className="eyebrow">
            System 3 of 4 ·{' '}
            {transmitter.role === 'equipment'
              ? 'Equipment room radio'
              : 'Control room decoding desk'}
          </p>
          <h3 ref={heading} tabIndex={-1}>
            Send a distress signal.
          </h3>
        </div>
        <span className={`power-indicator ${sent ? 'restored' : ''}`}>
          {sent ? 'Acknowledged' : `Stage ${transmitter.stage + 1} of 3`}
        </span>
      </div>
      <ol className="radio-stages">
        {['Identify relay', 'Decode challenge', 'Decode rescue reply'].map(
          (name, index) => (
            <li
              key={name}
              className={sent || index < transmitter.stage ? 'checkpoint-complete' : ''}
              aria-current={
                !sent && transmitter.stage === index ? 'step' : undefined
              }
            >
              <span className="checkpoint-lamp" aria-hidden="true" />
              <span>{name}<small>{sent || index < transmitter.stage ? 'Confirmed' : transmitter.stage === index ? 'Awaiting acknowledgment' : 'Standby'}</small></span>
            </li>
          ),
        )}
      </ol>
      {!partnerConnected && (
        <p className="notice" role="status">
          Your partner is reconnecting. Transmitter panel will resume when both of
          you are here.
        </p>
      )}
      <div
        className={`power-status ${sent ? 'restored' : transmitter.status === 'unanswered' ? 'tripped' : ''}`}
        role={transmitter.status === 'unanswered' ? 'alert' : 'status'}
      >
        {sent
          ? 'Rescue acknowledged your signal. Hatch preparation is authorized.'
          : transmitter.status === 'unanswered'
            ? 'No acknowledgment. Check the frequency, antenna, and decoded packet. Your completed stages are saved.'
            : `${['Locate the relay identified on the radio.', 'Relay located. Decode its challenge to establish contact.', 'Contact established. Decode the rescue reply to send your distress packet.'][transmitter.stage]} Reset restores this stage’s checkpoint.`}
      </div>
      <div className="puzzle-workspace">
        {transmitter.role === 'equipment' ? (
          <Radio
            view={transmitter}
            locked={locked}
            act={act}
          />
        ) : (
          <>
            <section className="panel-instructions">
              <h4>Transmitter decoding instructions</h4>
              <p>
                Ask your partner for the beacon identifier. Match it below and
                guide their coarse and fine dials. Only they can see the
                incoming messages.
              </p>
            </section>
            <div className="transmission-chart">
              {transmitter.chart.map((row) => (
                <section
                  className="channel-card"
                  key={row.service}
                  aria-label={`${row.service} channel`}
                >
                  <h5>{row.service}</h5>
                  <dl>
                    <div>
                      <dt>Frequency</dt>
                      <dd>
                        {(row.settings.frequencyKHz / 1000).toFixed(2)} MHz
                      </dd>
                    </div>
                    <div>
                      <dt>Antenna direction</dt>
                      <dd>{row.settings.bearing}</dd>
                    </div>
                  </dl>
                </section>
              ))}
            </div>
            {transmitter.stage > 0 && (
              <>
                <section className="panel-instructions decoding-rules">
                  <h4>Packet decoding rules</h4>
                  <p>
                    First translate each received symbol using the key. Then
                    read positions{' '}
                    <strong className="packet-order">
                      {transmitter.order.map((index) => index + 1).join(' → ')}
                    </strong>
                    . Finally add{' '}
                    <strong className="packet-shift">
                      {transmitter.shift}
                    </strong>{' '}
                    to each digit, wrapping 10 back to 0. Keep leading zeroes.
                  </p>
                </section>
                <div className="decoding-key" aria-label="Symbol decoding key">
                  {transmitter.legend.map((entry) => (
                    <span
                      key={entry.symbol}
                      data-symbol={entry.symbol}
                      data-digit={entry.digit}
                    >
                      {entry.symbol} = {entry.digit}
                    </span>
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </div>
      {sent && (
        <div className="power-success" role="status">
          <h4>Third system restored.</h4>
          <p>Rescue has your location. Prepare the hatch with your partner.</p>
          <button
            className="primary"
            disabled={disabled || !partnerConnected}
            onClick={() => void send({ type: 'continue', target: 'hatch' })}
          >
            Continue to hatch
          </button>
        </div>
      )}
    </div>
  )
}
