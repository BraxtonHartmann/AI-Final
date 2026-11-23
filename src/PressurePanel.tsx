import { useEffect, useRef } from 'react'
import { valves } from '../shared/protocol'
import type {
  PressureAction,
  PressureView,
  Request,
  ValvePosition,
} from '../shared/protocol'

interface Props {
  pressure: PressureView
  disabled: boolean
  partnerConnected: boolean
  send: (request: Request) => Promise<void>
}
const positionNames = ['Closed', 'Half', 'Full']
const stageNames = ['Equalize inner chambers', 'Prepare outer airlock']

export function PressurePanel({
  pressure,
  disabled,
  partnerConnected,
  send,
}: Props) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    heading.current?.focus()
  }, [pressure.status, pressure.stage])
  const drained = pressure.status === 'drained'
  const locked = disabled || !partnerConnected || drained
  function act(action: PressureAction) {
    void send({
      type: 'pressure',
      action,
      actionId: crypto.randomUUID(),
      expectedVersion: pressure.version,
    })
  }
  return (
    <div className="power-puzzle pressure-puzzle">
      <div className="puzzle-heading">
        <div>
          <p className="eyebrow">
            System 2 of 4 ·{' '}
            {pressure.role === 'control'
              ? 'Control room valves'
              : 'Equipment room gauges'}
          </p>
          <h3 ref={heading} tabIndex={-1}>
            Drain the airlock.
          </h3>
        </div>
        <span className={`power-indicator ${drained ? 'restored' : ''}`}>
          {drained ? 'Drained' : 'Sealed'}
        </span>
      </div>
      <ol className="pressure-stages" aria-label="Pressure stage progress">
        {stageNames.map((name, index) => (
          <li
            key={name}
            className={index < pressure.stage || drained ? 'complete' : ''}
            aria-current={
              !drained && pressure.stage === index ? 'step' : undefined
            }
          >
            <span aria-hidden="true">
              {index < pressure.stage || drained ? '✓' : index + 1}
            </span>
            {name}
          </li>
        ))}
      </ol>
      <p className="pressure-stage-label">
        Stage {pressure.stage + 1} of 2 · {stageNames[pressure.stage]}
      </p>
      {!partnerConnected && (
        <p className="notice" role="status">
          Your partner is reconnecting. Valve controls will resume when both of
          you are here.
        </p>
      )}
      <div
        className={`power-status ${drained ? 'restored' : ''}`}
        role="status"
      >
        {drained
          ? 'Airlock drained. The passage to the transmitter is clear.'
          : pressure.stage === 0
            ? 'Balance all three inner chambers, then run the pump to open the outer circuit.'
            : 'The outer circuit has changed the pressure load and target bands. Balance all three chambers again, then run the pump to drain the airlock.'}
      </div>
      <div className="puzzle-workspace">
        {pressure.role === 'control' ? (
          <>
            <div className="panel-instructions">
              <h4>Valve controls</h4>
              <p>
                Your partner has the gauges and pipe diagram. Each valve affects
                two chambers. Report its symbol and position, then coordinate
                one adjustment at a time.
              </p>
            </div>
            <div className="valve-grid" aria-label="Pressure valves">
              {valves.map((valve) => {
                const position = pressure.valves[valve.id]
                return (
                  <fieldset
                    className="position-valve"
                    key={valve.id}
                    aria-label={`${valve.label} valve`}
                  >
                    <legend>
                      <span aria-hidden="true">{valve.symbol}</span>
                    </legend>
                    <div
                      className={`valve-wheel position-${position}`}
                      aria-hidden="true"
                    >
                      <span />
                    </div>
                    <div className="valve-positions">
                      {positionNames.map((label, value) => (
                        <button
                          type="button"
                          className="secondary"
                          key={label}
                          aria-pressed={position === value}
                          disabled={locked}
                          onClick={() =>
                            act({
                              type: 'valve',
                              valve: valve.id,
                              position: value as ValvePosition,
                            })
                          }
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                )
              })}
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
                className="primary"
                disabled={locked}
                onClick={() => act({ type: 'pump' })}
              >
                Run pump
              </button>
            </div>
            <p className="field-help">
              Ask your partner to confirm all three gauges are safe before
              pumping. Reset restores this stage's starting valve positions.
            </p>
          </>
        ) : (
          <>
            <div className="panel-instructions">
              <h4>Pressure gauges</h4>
              <p>
                Your partner operates the valves. Read all three gauges and
                their target bands. Use the pipe diagram to suggest changes,
                then confirm the result before the next move.
              </p>
            </div>
            <div className="gauge-grid" aria-live="polite" aria-atomic="true">
              {pressure.readings.map((reading, index) => {
                const [low, high] = pressure.safeRanges[index]
                const condition =
                  reading < low
                    ? 'Below safe range'
                    : reading > high
                      ? 'Above safe range'
                      : 'In safe range'
                const label = `Chamber ${String.fromCharCode(65 + index)}`
                return (
                  <div
                    className={`pressure-gauge ${condition === 'In safe range' ? 'safe' : ''}`}
                    key={label}
                  >
                    <label htmlFor={`gauge-${index}`}>{label}</label>
                    <p className="gauge-reading">
                      {reading}
                      <span> kPa</span>
                    </p>
                    <p className="gauge-target" id={`range-${index}`}>
                      Target {low}–{high} kPa
                    </p>
                    <meter
                      id={`gauge-${index}`}
                      min={0}
                      max={100}
                      low={low}
                      high={high}
                      optimum={(low + high) / 2}
                      value={reading}
                      aria-valuetext={`${reading} kPa. ${condition}.`}
                      aria-describedby={`range-${index}`}
                    />
                    <div className="gauge-scale" aria-hidden="true">
                      <span>0</span>
                      <span>50</span>
                      <span>100 kPa</span>
                    </div>
                    <p className="gauge-condition">{condition}</p>
                  </div>
                )
              })}
            </div>
            <section className="pipe-diagram" aria-labelledby="pipe-title">
              <h4 id="pipe-title">Pipe diagram</h4>
              <p>
                Each step from Closed → Half or Half → Full changes pressure by
                the amounts below. Closing reverses the change.
              </p>
              <table aria-label="Pressure change per valve notch">
                <caption>Pressure change per notch · kPa</caption>
                <thead>
                  <tr>
                    <th scope="col">Valve</th>
                    <th scope="col">A</th>
                    <th scope="col">B</th>
                    <th scope="col">C</th>
                  </tr>
                </thead>
                <tbody>
                  {pressure.diagram.map((pipe) => {
                    const valve = valves.find(
                      (entry) => entry.id === pipe.valve,
                    )!
                    return (
                      <tr key={pipe.valve} aria-label={`${valve.label} pipe`}>
                        <th scope="row">
                          <span role="img" aria-label={valve.label}>
                            {valve.symbol}
                          </span>
                        </th>
                        {pipe.effects.map((effect, index) => (
                          <td key={index}>
                            {effect > 0 ? '+' : ''}
                            {effect}
                          </td>
                        ))}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </section>
          </>
        )}
      </div>
      {drained && (
        <div className="power-success" role="status">
          <h4>Second system restored.</h4>
          <p>
            The airlock is ready. Equipment operates the radio next, while
            Control reads the transmission chart.
          </p>
          <button
            className="primary"
            disabled={disabled || !partnerConnected}
            onClick={() =>
              void send({ type: 'continue', target: 'transmitter' })
            }
          >
            Continue to transmitter
          </button>
        </div>
      )}
    </div>
  )
}
