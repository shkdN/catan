import type { BoardGraph, GameState, HarborKind } from '@catan/engine'
import { edgeMidpoint, hexCenterPixel, vertexPixel } from '@catan/engine'

/**
 * Harbor badge position: radially outward from board center (separates nearby ports)
 * plus a small stagger along the edge so adjacent harbors do not stack.
 */
function harborPosition(
  graph: BoardGraph,
  eid: number,
  size: number,
  centers: { x: number; y: number }[],
) {
  const hk = graph.edgeHarbor[eid]
  if (!hk) return null
  const [v0, v1] = graph.edgeVertices[eid]!
  const p0 = vertexPixel(graph, v0, size)
  const p1 = vertexPixel(graph, v1, size)
  const mx = (p0.x + p1.x) / 2
  const my = (p0.y + p1.y) / 2
  const dx = p1.x - p0.x
  const dy = p1.y - p0.y
  const L = Math.hypot(dx, dy) || 1
  const tx = dx / L
  const ty = dy / L
  let bcx = 0
  let bcy = 0
  for (const c of centers) {
    bcx += c.x
    bcy += c.y
  }
  bcx /= Math.max(1, centers.length)
  bcy /= Math.max(1, centers.length)
  const vx = mx - bcx
  const vy = my - bcy
  let olen = Math.hypot(vx, vy)
  let ox: number
  let oy: number
  if (olen < 1e-3 || !Number.isFinite(olen)) {
    ox = -ty
    oy = tx
    olen = 1
  } else {
    ox = vx / olen
    oy = vy / olen
  }
  const radial = 26
  const along = Math.sin(eid * 1.37 + mx * 0.01) * 12
  const x = mx + ox * radial + tx * along
  const y = my + oy * radial + ty * along
  return { x, y, harbor: hk }
}

/** Small mooring peg on coastal edges that are not maritime harbors (fills “empty” coast). */
function mooringPosition(
  graph: BoardGraph,
  eid: number,
  size: number,
  centers: { x: number; y: number }[],
) {
  if (graph.edgeHarbor[eid]) return null
  const [ha, hb] = graph.edgeHexes[eid]!
  const coastal = (ha >= 0 && hb < 0) || (hb >= 0 && ha < 0)
  if (!coastal) return null
  const m = edgeMidpoint(graph, eid, size)
  const mx = m.x
  const my = m.y
  let bcx = 0
  let bcy = 0
  for (const c of centers) {
    bcx += c.x
    bcy += c.y
  }
  bcx /= Math.max(1, centers.length)
  bcy /= Math.max(1, centers.length)
  const vx = mx - bcx
  const vy = my - bcy
  let olen = Math.hypot(vx, vy)
  let ox: number
  let oy: number
  if (olen < 1e-3 || !Number.isFinite(olen)) {
    const [v0, v1] = graph.edgeVertices[eid]!
    const p0 = vertexPixel(graph, v0, size)
    const p1 = vertexPixel(graph, v1, size)
    const tx = p1.x - p0.x
    const ty = p1.y - p0.y
    const L = Math.hypot(tx, ty) || 1
    ox = -ty / L
    oy = tx / L
    olen = 1
  } else {
    ox = vx / olen
    oy = vy / olen
  }
  const radial = 10
  const along = Math.sin(eid * 2.1 + my * 0.02) * 6
  const [v0, v1] = graph.edgeVertices[eid]!
  const p0 = vertexPixel(graph, v0, size)
  const p1 = vertexPixel(graph, v1, size)
  const dx = p1.x - p0.x
  const dy = p1.y - p0.y
  const L = Math.hypot(dx, dy) || 1
  const tx = dx / L
  const ty = dy / L
  const x = mx + ox * radial + tx * along
  const y = my + oy * radial + ty * along
  return { x, y, eid }
}

function collectHarbors(
  graph: BoardGraph,
  size: number,
  centers: { x: number; y: number }[],
) {
  const list: { eid: number; x: number; y: number; harbor: HarborKind }[] = []
  for (let eid = 0; eid < graph.edgeCount; eid++) {
    const pos = harborPosition(graph, eid, size, centers)
    if (!pos) continue
    list.push({ eid, ...pos })
  }
  return list
}

function collectMoorings(
  graph: BoardGraph,
  size: number,
  centers: { x: number; y: number }[],
) {
  const list: { eid: number; x: number; y: number }[] = []
  for (let eid = 0; eid < graph.edgeCount; eid++) {
    const pos = mooringPosition(graph, eid, size, centers)
    if (!pos) continue
    list.push(pos)
  }
  return list
}

const HEX_SIZE = 52

/** Terrain tile art in `public/sprites/` (vector, repo-original). */
const terrainSprite: Record<string, string> = {
  wood: '/sprites/terrain-wood.svg',
  brick: '/sprites/terrain-brick.svg',
  sheep: '/sprites/terrain-sheep.svg',
  wheat: '/sprites/terrain-wheat.svg',
  ore: '/sprites/terrain-ore.svg',
  desert: '/sprites/terrain-desert.svg',
}

const terrainGradId: Record<string, string> = {
  wood: 'gradWood',
  brick: 'gradBrick',
  sheep: 'gradSheep',
  wheat: 'gradWheat',
  ore: 'gradOre',
  desert: 'gradDesert',
}

const terrainPatImg: Record<string, string> = {
  wood: 'patImgWood',
  brick: 'patImgBrick',
  sheep: 'patImgSheep',
  wheat: 'patImgWheat',
  ore: 'patImgOre',
  desert: 'patImgDesert',
}

/** Fill (buildings / roads) — high contrast on board. */
const PLAYER_FILL = ['#ef5350', '#42a5f5', '#ffee58', '#66bb6a']
const PLAYER_STROKE = ['#b71c1c', '#0d47a1', '#f57f17', '#1b5e20']
const PLAYER_ROOF = ['#e57373', '#64b5f6', '#fff176', '#81c784']

type Props = {
  state: GameState
  highlightVertices: Set<number>
  highlightEdges: Set<number>
  highlightHexes: Set<number>
  onPickVertex: (v: number) => void
  onPickEdge: (e: number) => void
  onPickHex: (h: number) => void
}

export default function Board({
  state,
  highlightVertices,
  highlightEdges,
  highlightHexes,
  onPickVertex,
  onPickEdge,
  onPickHex,
}: Props) {
  const {
    graph,
    terrain,
    number: pip,
    robberHex,
    roads,
    settlements,
    cities,
  } = state
  const centers = Array.from({ length: graph.hexCount }, (_, h) =>
    hexCenterPixel(graph, h, HEX_SIZE),
  )
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity
  for (const c of centers) {
    minX = Math.min(minX, c.x - HEX_SIZE)
    maxX = Math.max(maxX, c.x + HEX_SIZE)
    minY = Math.min(minY, c.y - HEX_SIZE)
    maxY = Math.max(maxY, c.y + HEX_SIZE)
  }
  const pad = 80
  const harborList = collectHarbors(graph, HEX_SIZE, centers)
  const mooringList = collectMoorings(graph, HEX_SIZE, centers)
  const harborMargin = 52
  const mooringMargin = 16
  let vx0 = minX - pad
  let vy0 = minY - pad
  let vx1 = maxX + pad
  let vy1 = maxY + pad
  for (const h of harborList) {
    vx0 = Math.min(vx0, h.x - harborMargin)
    vx1 = Math.max(vx1, h.x + harborMargin)
    vy0 = Math.min(vy0, h.y - harborMargin)
    vy1 = Math.max(vy1, h.y + harborMargin)
  }
  for (const m of mooringList) {
    vx0 = Math.min(vx0, m.x - mooringMargin)
    vx1 = Math.max(vx1, m.x + mooringMargin)
    vy0 = Math.min(vy0, m.y - mooringMargin)
    vy1 = Math.max(vy1, m.y + mooringMargin)
  }
  const vb = `${vx0} ${vy0} ${vx1 - vx0} ${vy1 - vy0}`

  function hexPolygon(h: number): string {
    const c = centers[h]!
    const pts: string[] = []
    for (let i = 0; i < 6; i++) {
      const ang = (Math.PI / 3) * i - Math.PI / 6
      const x = c.x + HEX_SIZE * Math.cos(ang)
      const y = c.y + HEX_SIZE * Math.sin(ang)
      pts.push(`${x},${y}`)
    }
    return pts.join(' ')
  }

  const chitR = 22
  const edgeHit = 14

  const spriteHref = (t: string) => terrainSprite[t] ?? terrainSprite.desert!

  return (
    <svg
      viewBox={vb}
      className="board-svg"
      role="img"
      aria-label="Island board"
    >
      <defs>
        <pattern
          id="paperTile"
          patternUnits="userSpaceOnUse"
          width="96"
          height="96"
        >
          <image
            href="/textures/paper-tile.svg"
            width="96"
            height="96"
            opacity="0.14"
          />
        </pattern>

        <linearGradient id="gradWood" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#4caf50" />
          <stop offset="100%" stopColor="#1b5e20" />
        </linearGradient>
        <linearGradient id="gradBrick" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#e64a19" />
          <stop offset="100%" stopColor="#4e342e" />
        </linearGradient>
        <linearGradient id="gradSheep" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#aed581" />
          <stop offset="100%" stopColor="#33691e" />
        </linearGradient>
        <linearGradient id="gradWheat" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffeb3b" />
          <stop offset="100%" stopColor="#f57c00" />
        </linearGradient>
        <linearGradient id="gradOre" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#90a4ae" />
          <stop offset="100%" stopColor="#263238" />
        </linearGradient>
        <linearGradient id="gradDesert" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#efebe9" />
          <stop offset="100%" stopColor="#8d6e63" />
        </linearGradient>

        {(['wood', 'brick', 'sheep', 'wheat', 'ore', 'desert'] as const).map(
          (key) => (
            <pattern
              key={key}
              id={terrainPatImg[key]}
              patternUnits="userSpaceOnUse"
              width={100}
              height={100}
            >
              <image
                href={spriteHref(key)}
                width={100}
                height={100}
                preserveAspectRatio="xMidYMid slice"
              />
            </pattern>
          ),
        )}
        <filter
          id="hexTileDrop"
          x="-40%"
          y="-40%"
          width="180%"
          height="180%"
        >
          <feDropShadow
            dx="0"
            dy="1.4"
            stdDeviation="1.6"
            floodColor="#030810"
            floodOpacity="0.42"
          />
        </filter>
      </defs>

      {Array.from({ length: graph.hexCount }, (_, h) => {
        const hi = highlightHexes.has(h)
        const t = terrain[h] ?? 'desert'
        const gid = terrainGradId[t] ?? 'gradDesert'
        const pid = terrainPatImg[t] ?? terrainPatImg.desert!
        return (
          <g key={`h${h}`} filter="url(#hexTileDrop)">
            <polygon
              points={hexPolygon(h)}
              fill={`url(#${gid})`}
              stroke={hi ? '#ffeb3b' : 'rgba(8, 20, 36, 0.72)'}
              strokeWidth={hi ? 3.6 : 2}
              style={{ cursor: hi ? 'pointer' : 'default' }}
              onClick={() => hi && onPickHex(h)}
            />
            <polygon
              points={hexPolygon(h)}
              fill={`url(#${pid})`}
              stroke="none"
              pointerEvents="none"
              opacity={0.94}
            />
            <polygon
              points={hexPolygon(h)}
              fill="url(#paperTile)"
              stroke="none"
              pointerEvents="none"
              opacity={0.22}
            />
            <polygon
              points={hexPolygon(h)}
              fill="none"
              stroke="rgba(255,255,255,0.22)"
              strokeWidth={1.1}
              pointerEvents="none"
            />
          </g>
        )
      })}

      {/* Harbors: 3:1 text only; 2:1 shows resource icon + ratio (Colonist-style cue). */}
      <g aria-label="Harbors">
        {harborList.map((h) => {
          const hk = h.harbor
          const isGeneric = hk.type === 'generic'
          const a11y =
            hk.type === 'generic'
              ? 'Generic port: trade three of one resource for one from the bank'
              : `Two-for-one ${hk.resource} port`
          const res = hk.type === 'specific' ? hk.resource : null
          return (
            <g
              key={`harbor-${h.eid}`}
              transform={`translate(${h.x},${h.y})`}
              pointerEvents="none"
            >
              <title>{a11y}</title>
              {isGeneric ? (
                <>
                  <rect
                    x={-26}
                    y={-13}
                    width={52}
                    height={26}
                    rx={8}
                    fill="#fffef7"
                    stroke="#1e3a5a"
                    strokeWidth={1.5}
                  />
                  <text
                    x={0}
                    y={5}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fontSize={14}
                    fontWeight={800}
                    fill="#102a43"
                    fontFamily="DM Sans, system-ui, sans-serif"
                  >
                    3:1
                  </text>
                </>
              ) : (
                <>
                  <rect
                    x={-32}
                    y={-14}
                    width={64}
                    height={28}
                    rx={8}
                    fill="#fffef7"
                    stroke="#1e3a5a"
                    strokeWidth={1.5}
                  />
                  <image
                    href={terrainSprite[res!]!}
                    x={-28}
                    y={-12}
                    width={24}
                    height={24}
                    preserveAspectRatio="xMidYMid slice"
                  />
                  <text
                    x={14}
                    y={5}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fontSize={12}
                    fontWeight={800}
                    fill="#102a43"
                    fontFamily="DM Sans, system-ui, sans-serif"
                  >
                    2:1
                  </text>
                </>
              )}
            </g>
          )
        })}
      </g>

      {/* Decorative moorings on every coastal edge without a trade harbor */}
      <g aria-label="Coastal moorings" pointerEvents="none">
        {mooringList.map((m) => (
          <g key={`moor-${m.eid}`} transform={`translate(${m.x},${m.y})`}>
            <title>Coast</title>
            <rect
              x={-2.5}
              y={-9}
              width={5}
              height={18}
              rx={1.2}
              fill="#5d4037"
              stroke="#3e2723"
              strokeWidth={0.8}
            />
            <rect x={-4} y={-11} width={8} height={3} rx={1} fill="#8d6e63" stroke="#4e342e" strokeWidth={0.5} />
          </g>
        ))}
      </g>

      {/* Placed roads */}
      <g aria-label="Roads">
        {roads.size > 0
          ? [...roads.entries()].map(([eid, pl]) => {
              const [v0, v1] = graph.edgeVertices[eid]!
              const p0 = vertexPixel(graph, v0, HEX_SIZE)
              const p1 = vertexPixel(graph, v1, HEX_SIZE)
              const fill = PLAYER_FILL[pl % PLAYER_FILL.length]!
              const stroke = PLAYER_STROKE[pl % PLAYER_STROKE.length]!
              return (
                <g key={`road-${eid}`}>
                  <line
                    x1={p0.x}
                    y1={p0.y}
                    x2={p1.x}
                    y2={p1.y}
                    stroke="#0a1628"
                    strokeWidth={11}
                    strokeLinecap="round"
                    opacity={0.45}
                    pointerEvents="none"
                  />
                  <line
                    x1={p0.x}
                    y1={p0.y}
                    x2={p1.x}
                    y2={p1.y}
                    stroke={fill}
                    strokeWidth={7}
                    strokeLinecap="round"
                    pointerEvents="none"
                  />
                  <line
                    x1={p0.x}
                    y1={p0.y}
                    x2={p1.x}
                    y2={p1.y}
                    stroke={stroke}
                    strokeWidth={1.5}
                    strokeLinecap="round"
                    opacity={0.85}
                    pointerEvents="none"
                  />
                </g>
              )
            })
          : null}
      </g>

      {/* Settlements (vertices that are not cities) */}
      <g aria-label="Settlements">
        {[...settlements.entries()]
          .filter(([vid]) => !cities.has(vid))
          .map(([vid, pl]) => {
            const p = vertexPixel(graph, vid, HEX_SIZE)
            const str = PLAYER_STROKE[pl % PLAYER_STROKE.length]!
            const roof = PLAYER_ROOF[pl % PLAYER_ROOF.length]!
            return (
              <g
                key={`set-${vid}`}
                transform={`translate(${p.x},${p.y})`}
                pointerEvents="none"
              >
                <rect
                  x={-8}
                  y={-1}
                  width={16}
                  height={11}
                  rx={1}
                  fill="#5d4037"
                  stroke={str}
                  strokeWidth={1.2}
                />
                <polygon
                  points="-10,-1 0,-11 10,-1"
                  fill={roof}
                  stroke={str}
                  strokeWidth={1.2}
                />
                <rect
                  x={-6}
                  y={2}
                  width={5}
                  height={6}
                  fill="#3e2723"
                  opacity={0.5}
                />
              </g>
            )
          })}
      </g>

      {/* Cities */}
      <g aria-label="Cities">
        {cities.size > 0
          ? [...cities.entries()].map(([vid, pl]) => {
              const p = vertexPixel(graph, vid, HEX_SIZE)
              const str = PLAYER_STROKE[pl % PLAYER_STROKE.length]!
              const roof = PLAYER_ROOF[pl % PLAYER_ROOF.length]!
              return (
                <g
                  key={`city-${vid}`}
                  transform={`translate(${p.x},${p.y})`}
                  pointerEvents="none"
                >
                  <rect
                    x={-14}
                    y={0}
                    width={28}
                    height={14}
                    rx={1.5}
                    fill="#4e342e"
                    stroke={str}
                    strokeWidth={1.5}
                  />
                  <polygon
                    points="-16,0 -4,-14 8,0"
                    fill={roof}
                    stroke={str}
                    strokeWidth={1.2}
                  />
                  <polygon
                    points="-2,0 10,-14 22,0"
                    fill={roof}
                    stroke={str}
                    strokeWidth={1.2}
                    opacity={0.95}
                  />
                  <rect
                    x={-10}
                    y={4}
                    width={5}
                    height={8}
                    fill="#3e2723"
                    opacity={0.55}
                  />
                  <rect
                    x={2}
                    y={4}
                    width={5}
                    height={8}
                    fill="#3e2723"
                    opacity={0.55}
                  />
                </g>
              )
            })
          : null}
      </g>

      {centers.map((c, h) => (
        <g key={`chit${h}`} pointerEvents="none">
          {pip[h] != null && (
            <>
              <circle
                cx={c.x}
                cy={c.y}
                r={chitR}
                fill="#f7f0e4"
                stroke="#7d5e32"
                strokeWidth={2}
              />
              <circle
                cx={c.x}
                cy={c.y}
                r={chitR - 3}
                fill="none"
                stroke="rgba(125,94,50,0.2)"
                strokeWidth={1}
              />
            </>
          )}
        </g>
      ))}

      {centers.map((c, h) => (
        <g key={`t${h}`} pointerEvents="none">
          {pip[h] != null && (
            <text
              x={c.x}
              y={c.y + 6}
              textAnchor="middle"
              fontSize={pip[h] === 6 || pip[h] === 8 ? 19 : 16}
              fill={pip[h] === 6 || pip[h] === 8 ? '#b71c1c' : '#2c2418'}
              fontWeight="800"
              fontFamily="DM Sans, system-ui, sans-serif"
              style={{
                paintOrder: 'stroke fill',
                stroke: 'rgba(255,255,255,0.35)',
                strokeWidth: 3,
              }}
            >
              {pip[h]}
            </text>
          )}
        </g>
      ))}

      {Array.from({ length: graph.edgeCount }, (_, e) => {
        const m = edgeMidpoint(graph, e, HEX_SIZE)
        const hi = highlightEdges.has(e)
        return (
          <g key={`e${e}`}>
            <rect
              x={m.x - edgeHit}
              y={m.y - edgeHit}
              width={edgeHit * 2}
              height={edgeHit * 2}
              rx={4}
              transform={`rotate(30 ${m.x} ${m.y})`}
              fill="transparent"
              stroke="none"
              style={{
                cursor: hi ? 'pointer' : 'default',
                pointerEvents: hi ? 'auto' : 'none',
              }}
              onClick={() => hi && onPickEdge(e)}
            />
            {hi && (
              <rect
                x={m.x - 7}
                y={m.y - 7}
                width={14}
                height={14}
                rx={3}
                transform={`rotate(30 ${m.x} ${m.y})`}
                fill="rgba(255,214,120,0.92)"
                stroke="#a06010"
                strokeWidth={2}
                pointerEvents="none"
              />
            )}
          </g>
        )
      })}

      {Array.from({ length: graph.vertexCount }, (_, v) => {
        const p = vertexPixel(graph, v, HEX_SIZE)
        const hi = highlightVertices.has(v)
        const hitR = 14
        return (
          <g key={`v${v}`}>
            <circle
              cx={p.x}
              cy={p.y}
              r={hitR}
              fill="transparent"
              stroke="none"
              style={{
                cursor: hi ? 'pointer' : 'default',
                pointerEvents: hi ? 'auto' : 'none',
              }}
              onClick={() => hi && onPickVertex(v)}
            />
            {hi && (
              <circle
                cx={p.x}
                cy={p.y}
                r={10}
                fill="rgba(255,230,140,0.95)"
                stroke="#b87300"
                strokeWidth={2.5}
                pointerEvents="none"
              />
            )}
          </g>
        )
      })}

      {(() => {
        const c = centers[robberHex]!
        const y0 = c.y - 8
        return (
          <g
            key="robber"
            transform={`translate(${c.x},${y0})`}
            style={{ pointerEvents: 'none' }}
            aria-label="Robber"
          >
            <ellipse cx={0} cy={18} rx={14} ry={8} fill="rgba(0,0,0,0.35)" />
            <path
              d="M-10 14 Q-12 -2 0 -14 Q12 -2 10 14 Z"
              fill="#2a1f3d"
              stroke="#0d0814"
              strokeWidth={1.5}
            />
            <circle
              cx={0}
              cy={-16}
              r={7}
              fill="#d4a574"
              stroke="#3d2918"
              strokeWidth={1.2}
            />
            <path d="M-8 -20 L8 -20 L6 -14 L-6 -14 Z" fill="#1a1424" />
          </g>
        )
      })()}
    </svg>
  )
}
