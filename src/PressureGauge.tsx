interface Props {
  reading: number
  low: number
  high: number
  index: number
}
const point = (value: number, radius = 72) => {
  const angle = ((135 + value * 2.7) * Math.PI) / 180
  return [100 + radius * Math.cos(angle), 100 + radius * Math.sin(angle)]
}
function arc(from: number, to: number) {
  const a = point(from),
    b = point(to)
  return `M${a[0]},${a[1]} A72,72 0 ${to - from > 180 / 2.7 ? 1 : 0} 1 ${b[0]},${b[1]}`
}
export function PressureGauge({ reading, low, high, index }: Props) {
  const label = `Chamber ${String.fromCharCode(65 + index)}`
  const safe = reading >= low && reading <= high
  const condition = safe
    ? 'In safe range'
    : reading < low
      ? 'Below safe range'
      : 'Above safe range'
  const warningLow = Math.max(0, low - 8),
    warningHigh = Math.min(100, high + 8)
  return (
    <div className={`pressure-gauge ${safe ? 'safe' : ''}`} data-safe={safe}>
      <label htmlFor={`gauge-${index}`}>{label}</label>
      <svg
        className="pressure-dial"
        viewBox="0 0 200 188"
        role="img"
        aria-label={`${label} needle gauge: ${reading} kPa, ${condition.toLowerCase()}. Green zone ${low} to ${high} kPa.`}
      >
        <circle cx="100" cy="100" r="88" className="gauge-bezel" />
        <circle cx="100" cy="100" r="81" className="gauge-face" />
        {(
          [
            [0, warningLow, 'danger'],
            [warningLow, low, 'warning'],
            [low, high, 'green'],
            [high, warningHigh, 'warning'],
            [warningHigh, 100, 'danger'],
          ] as const
        ).map(([a, b, zone], i) => (
          <path
            key={i}
            d={arc(a, b)}
            className={`dial-zone ${zone}`}
            data-zone={zone === 'green' ? 'green' : undefined}
            data-low={zone === 'green' ? low : undefined}
            data-high={zone === 'green' ? high : undefined}
          />
        ))}
        {Array.from({ length: 21 }, (_, i) => {
          const value = i * 5,
            a = point(value, 59),
            b = point(value, i % 2 ? 63 : 66)
          return (
            <line
              key={i}
              x1={a[0]}
              y1={a[1]}
              x2={b[0]}
              y2={b[1]}
              className="dial-tick"
            />
          )
        })}
        {[0, 25, 50, 75, 100].map((value) => {
          const [x, y] = point(value, 47)
          return (
            <text key={value} x={x} y={y} className="dial-number">
              {value}
            </text>
          )
        })}
        <text x="100" y="136" className="dial-unit">
          kPa
        </text>
        <g
          className="gauge-needle"
          data-reading={reading}
          style={{ transform: `rotate(${135 + reading * 2.7}deg)` }}
        >
          <path d="M86 97 L162 100 L86 103 Z" />
        </g>
        <circle cx="100" cy="100" r="7" className="dial-hub" />
      </svg>
      <p className="gauge-reading">
        {reading}
        <span> kPa</span>
      </p>
      <p className="gauge-target" id={`range-${index}`}>
        Green zone {low}–{high} kPa
      </p>
      <meter
        className="gauge-accessible-meter"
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
      <p className="gauge-condition">{condition}</p>
    </div>
  )
}
