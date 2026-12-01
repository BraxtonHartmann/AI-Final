import { memo } from 'react'
import type { NavigationView } from '../shared/protocol'
import { visibilityPolygon, VISIBILITY_RADIUS } from '../shared/visibility'

export const MazeFog = memo(
  function MazeFog({
    navigation,
    lightId,
  }: {
    navigation: NavigationView
    lightId: string
  }) {
    const { position, lightsOn } = navigation
    const points = visibilityPolygon(navigation)
      .map((p) => `${24 + p.x * 36},${24 + p.y * 36}`)
      .join(' ')
    return (
      <>
        <defs>
          <radialGradient
            id={`${lightId}-falloff`}
            cx={42 + position.x * 36}
            cy={42 + position.y * 36}
            r={VISIBILITY_RADIUS * 36}
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0" stopColor="black" />
            <stop offset=".55" stopColor="black" />
            <stop offset="1" stopColor="white" />
          </radialGradient>
          <mask
            id={`${lightId}-visibility`}
            x="0"
            y="0"
            width="408"
            height="408"
            maskUnits="userSpaceOnUse"
            style={{ maskType: 'luminance' }}
          >
            <rect width="408" height="408" fill="white" />
            <g
              data-testid="maze-lantern"
              data-position={`${position.x},${position.y}`}
            >
              <polygon
                data-testid="maze-visible-area"
                points={points}
                fill={`url(#${lightId}-falloff)`}
              />
            </g>
          </mask>
        </defs>
        <rect
          className="maze-darkness"
          data-testid="maze-darkness"
          data-lights-on={lightsOn}
          width="408"
          height="408"
          fill="#02070c"
          mask={`url(#${lightId}-visibility)`}
          style={{ opacity: lightsOn ? 0 : 1 }}
          aria-hidden="true"
        />
      </>
    )
  },
  (before, after) =>
    before.lightId === after.lightId &&
    before.navigation.lightsOn &&
    after.navigation.lightsOn,
)
