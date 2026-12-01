import { MazeFog } from './MazeFog'
import { useRef, useId } from 'react'
import type {
  Direction,
  NavigationView,
  Request,
  MapPoint,
} from '../shared/protocol'
const colors: Record<string, string> = {
  blue: '#68b6ff',
  red: '#ff8585',
  green: '#6fda98',
  gold: '#f5d56e',
  purple: '#bb9aff',
  cyan: '#65d9db',
  pink: '#f39ccd',
  orange: '#ffb574',
}
const marks: Record<string, string> = {
  blue: 'B',
  red: 'R',
  green: 'G',
  gold: 'Y',
  purple: 'P',
  cyan: 'C',
  pink: 'M',
  orange: 'O',
}
const coordinate = (p: MapPoint) => String.fromCharCode(65 + p.x) + (p.y + 1)
const center = (p: MapPoint) => [42 + p.x * 36, 42 + p.y * 36]
function edgeLine(edge: [MapPoint, MapPoint]) {
  const [ax, ay] = center(edge[0]),
    [bx, by] = center(edge[1]),
    x = (ax + bx) / 2,
    y = (ay + by) / 2
  return ax === bx ? [x - 13, y, x + 13, y] : [x, y - 13, x, y + 13]
}
export function StationMap({
  navigation,
  runId,
  disabled,
  error,
  nextTarget,
  send,
}: {
  navigation: NavigationView
  runId: string
  disabled: boolean
  error: string
  nextTarget?: 'pressure' | 'transmitter' | 'hatch'
  send: (request: Request) => Promise<void>
}) {
  const lightId = useId().replace(/:/g, '')
  const lastMove = useRef(0),
    { position, target } = navigation
  function move(direction: Direction) {
    if (!disabled)
      void send({
        type: 'navigate',
        direction,
        runId,
        actionId: crypto.randomUUID(),
      })
  }
  const atStation = position.x === target.x && position.y === target.y
  const open = () => {
    if (!disabled && atStation && !navigation.evacuating)
      void send({ type: 'console', open: true, runId })
  }
  return (
    <section className="station-exploration" aria-label="Station exploration">
      {error && (
        <p className="notice" role="status">
          {error}
        </p>
      )}
      <div className="map-mission">
        <p className="eyebrow">
          {navigation.role === 'equipment' ? 'Equipment maze' : 'Control maze'}{' '}
          · Separate station wings
        </p>
        <h2>
          {navigation.evacuating
            ? 'Reach the exit at H10'
            : position.open
              ? 'Station connection'
              : target.name}
        </h2>
        <p>
          {navigation.evacuating
            ? navigation.atExit
              ? 'You reached your exit. Guide your partner to theirs.'
              : 'The hatch is released. Both players must walk to H10 to escape.'
            : position.open
              ? 'Panel connected. Close it to return to your maze.'
              : `Stand at ${coordinate(target)} to open ${target.name.toLowerCase()}.`}
        </p>
      </div>
      {position.open ? (
        <button
          className="secondary"
          disabled={disabled}
          onClick={() => void send({ type: 'console', open: false, runId })}
        >
          Back to station map
        </button>
      ) : (
        <>
          {nextTarget && (
            <p className="notice">
              <strong>System restored. The next route is unlocked.</strong>{' '}
              <button
                className="secondary"
                disabled={disabled}
                onClick={() =>
                  void send({ type: 'continue', target: nextTarget, runId })
                }
              >
                Set next objective:{' '}
                {nextTarget === 'pressure'
                  ? 'airlock'
                  : nextTarget === 'transmitter'
                    ? 'communications'
                    : 'hatch'}
              </button>
            </p>
          )}
          <div
            className="station-map"
            tabIndex={0}
            role="group"
            aria-label="Station map movement"
            data-navigation={JSON.stringify(navigation)}
            onKeyDown={(event) => {
              const direction = (
                {
                  w: 'up',
                  a: 'left',
                  s: 'down',
                  d: 'right',
                  ArrowUp: 'up',
                  ArrowDown: 'down',
                  ArrowLeft: 'left',
                  ArrowRight: 'right',
                } as Record<string, Direction>
              )[event.key]
              if (direction) {
                event.preventDefault()
                if (Date.now() - lastMove.current >= 140) {
                  lastMove.current = Date.now()
                  move(direction)
                }
              }
              if (event.key.toLowerCase() === 'e' || event.key === 'Enter') {
                event.preventDefault()
                open()
              }
            }}
          >
            <p className="maze-lighting-status" role="status">
              {navigation.lightsOn
                ? 'Station lighting restored.'
                : 'Emergency light only — walls and closed gates block your view.'}
            </p>
            <svg
              viewBox="0 0 408 408"
              role="img"
              aria-label={`${navigation.role} maze. You are at ${coordinate(position)}. Objective: ${target.name} at ${coordinate(target)}.`}
            >
              <rect width="408" height="408" fill="#0a202a" />
              {Array.from({ length: 10 }, (_, i) => (
                <g key={i}>
                  <text x={42 + i * 36} y="12" className="maze-coordinate">
                    {String.fromCharCode(65 + i)}
                  </text>
                  <text x="11" y={42 + i * 36} className="maze-coordinate">
                    {i + 1}
                  </text>
                </g>
              ))}
              {Array.from({ length: 100 }, (_, cell) => (
                <rect
                  key={cell}
                  x={24 + (cell % 10) * 36}
                  y={24 + Math.floor(cell / 10) * 36}
                  width="36"
                  height="36"
                  fill={
                    ((cell % 10) + Math.floor(cell / 10)) % 2
                      ? '#17313e'
                      : '#142c37'
                  }
                  stroke="#29434d"
                  strokeWidth=".4"
                />
              ))}
              {navigation.walls.map(([a, b], i) => (
                <line
                  key={i}
                  x1={24 + a[0] * 36}
                  y1={24 + a[1] * 36}
                  x2={24 + b[0] * 36}
                  y2={24 + b[1] * 36}
                  stroke="#93b5bd"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              ))}
              {navigation.locks
                .filter(
                  (lock) =>
                    !lock.open &&
                    !navigation.gates.some(
                      (g) =>
                        g.edge.every(
                          (p, i) =>
                            p.x === lock.edge[i].x && p.y === lock.edge[i].y,
                        ) ||
                        g.edge.every(
                          (p, i) =>
                            p.x === lock.edge[1 - i].x &&
                            p.y === lock.edge[1 - i].y,
                        ),
                    ),
                )
                .map((lock, i) => {
                  const [x1, y1, x2, y2] = edgeLine(lock.edge)
                  return (
                    <line
                      key={i}
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke="#d2d9da"
                      strokeWidth="6"
                      strokeDasharray="3 3"
                    >
                      <title>
                        Complete system {lock.requiredSystem} to open
                      </title>
                    </line>
                  )
                })}
              {navigation.gates.map((g) => {
                const [x1, y1, x2, y2] = edgeLine(g.edge),
                  x = (x1 + x2) / 2,
                  y = (y1 + y2) / 2
                return (
                  <g key={g.id} data-testid={`gate-${g.id}`} data-open={g.open}>
                    <title>
                      {g.color} gate: {g.open ? 'open' : 'closed'}
                    </title>
                    <line
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke={colors[g.id]}
                      strokeWidth="6"
                      opacity={g.open ? 0.45 : 1}
                      strokeDasharray={g.open ? '3 5' : undefined}
                    />
                    <text
                      x={x - 9}
                      y={y - 12}
                      className="maze-marker"
                      fill={colors[g.id]}
                    >
                      {marks[g.id]}
                    </text>
                  </g>
                )
              })}
              {navigation.plates.map((p) => {
                const [x, y] = center(p.position)
                return (
                  <g key={p.id}>
                    <title>
                      {p.color} pressure plate at {coordinate(p.position)}
                    </title>
                    <circle
                      cx={x}
                      cy={y}
                      r="12"
                      fill={p.held ? colors[p.id] : '#112b36'}
                      stroke={colors[p.id]}
                      strokeWidth="3"
                    />
                    <text
                      x={x}
                      y={y}
                      className="maze-plate-letter"
                      fill={p.held ? '#102632' : colors[p.id]}
                    >
                      {marks[p.id]}
                    </text>
                  </g>
                )
              })}
              {navigation.stations.map((s) => {
                const [x, y] = center(s)
                return (
                  <g key={s.system}>
                    <title>
                      {s.name} at {coordinate(s)}
                    </title>
                    <rect
                      x={x - 10}
                      y={y - 10}
                      width="20"
                      height="20"
                      rx="3"
                      fill={
                        s.system === target.system && !navigation.evacuating
                          ? '#b8e0c7'
                          : '#29434d'
                      }
                      stroke="#c2d7dc"
                    />
                    <text
                      x={x}
                      y={y}
                      className="maze-plate-letter"
                      fill={
                        s.system === target.system && !navigation.evacuating
                          ? '#102632'
                          : '#e5eeef'
                      }
                    >
                      {s.system}
                    </text>
                  </g>
                )
              })}
              <text
                x={42 + (navigation.role === 'equipment' ? 6 : 4) * 36}
                y="42"
                className="maze-marker"
                fill="#dbe9ed"
              >
                S
              </text>
              <text
                x={42 + 7 * 36}
                y={42 + 9 * 36}
                className="maze-marker"
                fill="#b8e0c7"
              >
                E
              </text>
              <g
                className="explorer-sprite"
                transform={`translate(${42 + position.x * 36} ${42 + position.y * 36})`}
              >
                <circle r="15" fill="none" stroke="#f2eee2" strokeWidth="2" />
                <circle cy="-5" r="6" fill="#e9d7be" />
                <rect
                  x="-6"
                  y="1"
                  width="12"
                  height="10"
                  rx="3"
                  fill={navigation.role === 'equipment' ? '#f4c66d' : '#9ac8ef'}
                />
              </g>
              <MazeFog navigation={navigation} lightId={lightId} />
            </svg>
          </div>
          <p className="map-location" role="status">
            Position:{' '}
            <span data-testid="map-position">{coordinate(position)}</span> ·
            Objective: {navigation.evacuating ? 'Exit' : target.name} (
            {coordinate(target)})
          </p>
          <div className="map-controls">
            <div className="map-direction-pad" aria-label="Movement controls">
              {(['up', 'left', 'down', 'right'] as const).map((d, i) => (
                <button
                  key={d}
                  className={`secondary ${['north', 'west', 'south', 'east'][i]}`}
                  disabled={disabled}
                  aria-label={`Move ${d}`}
                  onClick={() => move(d)}
                >
                  {['↑', '←', '↓', '→'][i]}
                </button>
              ))}
            </div>
            <div>
              {!navigation.evacuating && (
                <button
                  className="primary"
                  disabled={disabled || !atStation}
                  onClick={open}
                >
                  Open {target.name.toLowerCase()}
                </button>
              )}
              <p className="field-help">
                Click the maze, then use WASD / arrow keys. E or Enter opens
                your station. Letters identify colors; squares 1–4 are puzzle
                stations.
              </p>
            </div>
          </div>
          <div className="map-legend">
            <span>● Lettered circles: plates for your partner</span>
            <span>┃ Matching bars: gates controlled by partner</span>
            <span>Dashed colored gate: open</span>
            <span>Gray seal: complete the previous system</span>
            <span>E: exit after hatch release</span>
          </div>
          <div className="map-station-list">
            {navigation.stations.map((s) => (
              <span key={s.system}>
                {s.system}. {s.name} · {coordinate(s)}
              </span>
            ))}
          </div>
        </>
      )}
    </section>
  )
}
