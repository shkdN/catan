import { createElement } from 'react'
import type { Resource } from '@catan/shared'
import type { BoardGraph, GameState, HarborKind } from '@catan/engine'
import { edgeMidpoint, hexCenterPixel, vertexPixel } from '@catan/engine'
import type { LucideIcon } from 'lucide-react'
import { Cloud, Mountain, ToyBrick, Trees, Wheat } from 'lucide-react'

type CoastalDock = {
  eid: number
  mx: number
  my: number
  bx: number
  by: number
  /** Settlement corners at the ends of this coastal hex edge (vertex pixels). */
  v0x: number
  v0y: number
  v1x: number
  v1y: number
  tanDeg: number
  outDeg: number
  harbor: HarborKind | null
}

/** Every perimeter sea–land edge gets a dock: harbors show trade badges; others show a small pier. */
function collectCoastalDocks(
  graph: BoardGraph,
  size: number,
  centers: { x: number; y: number }[],
): CoastalDock[] {
  const list: CoastalDock[] = []
  for (let eid = 0; eid < graph.edgeCount; eid++) {
    const [ha, hb] = graph.edgeHexes[eid]!
    const coastal = (ha >= 0 && hb < 0) || (hb >= 0 && ha < 0)
    if (!coastal) continue
    const landHex = ha >= 0 ? ha : hb
    const H = centers[landHex]!
    const m = edgeMidpoint(graph, eid, size)
    const mx = m.x
    const my = m.y
    const [v0, v1] = graph.edgeVertices[eid]!
    const p0 = vertexPixel(graph, v0, size)
    const p1 = vertexPixel(graph, v1, size)
    const dx = p1.x - p0.x
    const dy = p1.y - p0.y
    const L = Math.hypot(dx, dy) || 1
    const tx = dx / L
    const ty = dy / L
    let ox = mx - H.x
    let oy = my - H.y
    const olen = Math.hypot(ox, oy) || 1
    ox /= olen
    oy /= olen
    const harbor = graph.edgeHarbor[eid]
    /** Far out in the water; pier lines run from (bx,by) to both settlement corners of this coastal edge. */
    const badgeOffset = harbor ? 58 : 42
    const bx = mx + ox * badgeOffset
    const by = my + oy * badgeOffset
    const tanDeg = (Math.atan2(ty, tx) * 180) / Math.PI
    const outDeg = (Math.atan2(oy, ox) * 180) / Math.PI
    list.push({
      eid,
      mx,
      my,
      bx,
      by,
      v0x: p0.x,
      v0y: p0.y,
      v1x: p1.x,
      v1y: p1.y,
      tanDeg,
      outDeg,
      harbor,
    })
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

const dockResourceLucide: Record<Resource, LucideIcon> = {
  wood: Trees,
  brick: ToyBrick,
  sheep: Cloud,
  wheat: Wheat,
  ore: Mountain,
}

function DockResourceIcon({ resource }: { resource: Resource }) {
  const Icon = dockResourceLucide[resource]
  return (
    <foreignObject x={-28} y={-12} width={24} height={24} pointerEvents="none">
      {createElement(
        'div',
        {
          xmlns: 'http://www.w3.org/1999/xhtml',
          className: 'board-dock-res-fo-inner',
        },
        <Icon size={22} strokeWidth={2.2} aria-hidden />,
      )}
    </foreignObject>
  )
}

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
  const coastalDocks = collectCoastalDocks(graph, HEX_SIZE, centers)
  const dockMargin = 96
  let vx0 = minX - pad
  let vy0 = minY - pad
  let vx1 = maxX + pad
  let vy1 = maxY + pad
  for (const d of coastalDocks) {
    vx0 = Math.min(vx0, d.bx - dockMargin, d.v0x, d.v1x)
    vx1 = Math.max(vx1, d.bx + dockMargin, d.v0x, d.v1x)
    vy0 = Math.min(vy0, d.by - dockMargin, d.v0y, d.v1y)
    vy1 = Math.max(vy1, d.by + dockMargin, d.v0y, d.v1y)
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

      {/* Pier lines from open water to both settlement corners of the coastal hex edge */}
      <g aria-label="Dock connectors" pointerEvents="none">
        {coastalDocks.map((d) => (
          <g key={`dock-conn-${d.eid}`}>
            <line
              x1={d.bx}
              y1={d.by}
              x2={d.v0x}
              y2={d.v0y}
              stroke="#3d2817"
              strokeWidth={2.4}
              strokeLinecap="round"
              strokeOpacity={0.9}
            />
            <line
              x1={d.bx}
              y1={d.by}
              x2={d.v1x}
              y2={d.v1y}
              stroke="#3d2817"
              strokeWidth={2.4}
              strokeLinecap="round"
              strokeOpacity={0.9}
            />
          </g>
        ))}
      </g>

      {/* Coastal docks: trade harbors + plain piers on every sea-facing hex edge */}
      <g aria-label="Coastal docks" pointerEvents="none">
        {coastalDocks.map((d) => {
          const hk = d.harbor
          if (hk) {
            const isGeneric = hk.type === 'generic'
            const a11y =
              hk.type === 'generic'
                ? 'Generic port: trade three of one resource for one from the bank'
                : `Two-for-one ${hk.resource} port`
            const res = hk.type === 'specific' ? hk.resource : null
            return (
              <g
                key={`dock-${d.eid}`}
                transform={`translate(${d.bx},${d.by}) rotate(${d.tanDeg})`}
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
                    <DockResourceIcon resource={res!} />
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
          }
          return (
            <g
              key={`dock-${d.eid}`}
              transform={`translate(${d.bx},${d.by}) rotate(${d.outDeg - 90})`}
            >
              <title>Coastal dock</title>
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
              <rect
                x={-4}
                y={-11}
                width={8}
                height={3}
                rx={1}
                fill="#8d6e63"
                stroke="#4e342e"
                strokeWidth={0.5}
              />
            </g>
          )
        })}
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
              className="board-hex-pip-num"
              x={c.x}
              y={c.y + 6}
              textAnchor="middle"
              fontSize={pip[h] === 6 || pip[h] === 8 ? 19 : 16}
              fill={pip[h] === 6 || pip[h] === 8 ? '#b71c1c' : '#1a1208'}
              fontWeight="800"
              fontFamily="DM Sans, system-ui, sans-serif"
              style={{
                paintOrder: 'stroke fill',
                stroke: 'rgba(255,255,255,0.92)',
                strokeWidth: 4,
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
