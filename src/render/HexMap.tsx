/**
 * 六边形地图渲染层（SVG）。
 *
 * 只负责把 state 画出来；支持滚轮缩放与拖拽平移。
 * 换 PixiJS 时只需替换本文件与 render/territory.ts，其它层不受影响。
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { GameState } from '../core/types'
import { CITY_SEEDS, MAP_COLS, MAP_ROWS, REGIONS, RIVERS, ROAD_PAIRS, TERRAIN_GRID } from '../core/data/map'
import { TERRAINS } from '../core/data/terrain'
import { findPath } from '../core/pathfinding'
import { hexKey, type Pixel } from '../core/hex'
import { factionColor, factionName } from '../core/selectors'
import { cityIntelLevel, legionCurrentHex, visibleHexKeys } from '../core/fog'
import { legionSupplyView } from '../core/sim/supply'
import { computeTerritory } from './territory'
import { shade, tileNoise } from './colors'
import { estimateTextWidth, layoutMapLabels } from './mapLabels'

const FX = Math.sqrt(3)

const SITE_COLORS: Record<string, string> = {
  vein: '#c9a961',
  herb: '#6fd3a8',
  beast: '#b5442e',
  jade: '#8a6fb0',
}

/** 秘境按 1–5 阶由青到赤，与危险度对应 */
const DUNGEON_TIER_COLORS = ['#5f9f86', '#6a8fb0', '#8a6fb0', '#b07a6f', '#c9492f']

const MIN_ZOOM = 0.75
const MAX_ZOOM = 4

/**
 * 道路几何只依赖静态地图与城址，模块加载时算一次即可。
 * 之前每次渲染都对 90+ 条商路做 A*，大地图上会明显卡顿。
 */
const CITY_HEX_BY_ID = new Map(CITY_SEEDS.map((seed) => [seed.id, seed.hex]))
const ROAD_HEX_PATHS = ROAD_PAIRS.map(([fromId, toId]) => {
  const from = CITY_HEX_BY_ID.get(fromId)
  const to = CITY_HEX_BY_ID.get(toId)
  if (!from || !to) return null
  const result = findPath(from, to)
  if (!result.reachable || result.path.length < 2) return null
  return result.path
}).filter((path): path is NonNullable<typeof path> => !!path)

/** 在 canvas 上画一格六边形，供地形 / 迷雾图层复用 */
function hexPath(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  ctx.beginPath()
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 30)
    const px = x + size * Math.cos(angle)
    const py = y + size * Math.sin(angle)
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
}

/**
 * 9120 格地形如果逐格生成 SVG polygon，React 与浏览器都会被拖垮。
 * 这里一次性画到 canvas，再作为单张 SVG <image> 嵌入，DOM 节点从近万降到 1。
 */
function renderTerrainImage(R: number, ox: number, oy: number, vw: number, vh: number): string {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.ceil(vw))
  canvas.height = Math.max(1, Math.ceil(vh))
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''
  for (let r = 0; r < MAP_ROWS; r++) {
    for (let c = 0; c < MAP_COLS; c++) {
      const terrain = TERRAINS[TERRAIN_GRID[r][c]]
      const x = ox + R * FX * (c + 0.5 * (r & 1))
      const y = oy + R * 1.5 * r
      const variance = tileNoise(c, r) * 0.045
      hexPath(ctx, x, y, R)
      ctx.fillStyle = shade(terrain.fill, variance)
      ctx.fill()
      if (terrain.key !== 'abyss') {
        ctx.strokeStyle = 'rgba(0,0,0,0.26)'
        ctx.lineWidth = 0.8
        ctx.stroke()
      }
    }
  }
  return canvas.toDataURL('image/png')
}

/** 领土染色画到独立透明 canvas，避免为每格生成一个 SVG polygon */
function renderTerritoryImage(
  game: GameState,
  tiles: Array<{ c: number; r: number; owner: string }>,
  R: number,
  ox: number,
  oy: number,
  vw: number,
  vh: number,
): string {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.ceil(vw))
  canvas.height = Math.max(1, Math.ceil(vh))
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''
  ctx.globalAlpha = 0.1
  for (const tile of tiles) {
    hexPath(ctx, ox + R * FX * (tile.c + 0.5 * (tile.r & 1)), oy + R * 1.5 * tile.r, R)
    ctx.fillStyle = factionColor(game, tile.owner)
    ctx.fill()
  }
  return canvas.toDataURL('image/png')
}

/** 迷雾同样画成一张透明 canvas：未探明整图黑，已探明挖洞，旧报半透明 */
function renderFogImage(
  fog: Record<string, 1> | undefined,
  visible: Set<string>,
  R: number,
  ox: number,
  oy: number,
  vw: number,
  vh: number,
): string {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.ceil(vw))
  canvas.height = Math.max(1, Math.ceil(vh))
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''
  ctx.fillStyle = 'rgba(3,6,5,0.9)'
  ctx.fillRect(0, 0, vw, vh)
  ctx.globalCompositeOperation = 'destination-out'
  for (const key of Object.keys(fog ?? {})) {
    const [c, r] = key.split(',').map(Number)
    if (!Number.isFinite(c) || !Number.isFinite(r)) continue
    hexPath(ctx, ox + R * FX * (c + 0.5 * (r & 1)), oy + R * 1.5 * r, R * 1.01)
    ctx.fill()
  }
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = 'rgba(5,10,8,0.5)'
  for (const key of Object.keys(fog ?? {})) {
    if (visible.has(key)) continue
    const [c, r] = key.split(',').map(Number)
    if (!Number.isFinite(c) || !Number.isFinite(r)) continue
    hexPath(ctx, ox + R * FX * (c + 0.5 * (r & 1)), oy + R * 1.5 * r, R * 1.01)
    ctx.fill()
  }
  return canvas.toDataURL('image/png')
}

function clamp(value: number, min: number, max: number): number {
  if (max < min) return min
  return Math.min(max, Math.max(min, value))
}

export interface HexMapProps {
  game: GameState
  selectedCityId: string | null
  onSelectCity: (cityId: string | null) => void
  onSelectDungeon?: (dungeonId: string) => void
}

export function HexMap({ game, selectedCityId, onSelectCity, onSelectDungeon }: HexMapProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState({ width: 900, height: 620 })
  const [camera, setCamera] = useState({ cx: -1, cy: -1, zoom: 1 })
  const dragRef = useRef<{ x: number; y: number; cx: number; cy: number; moved: boolean } | null>(null)
  const suppressClick = useRef(false)

  useEffect(() => {
    const element = hostRef.current
    if (!element) return
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect
      if (rect && rect.width > 0 && rect.height > 0) setBox({ width: rect.width, height: rect.height })
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const element = hostRef.current
    if (!element) return
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      setCamera((current) => ({
        ...current,
        zoom: clamp(current.zoom * Math.exp(-event.deltaY * 0.0015), MIN_ZOOM, MAX_ZOOM),
      }))
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => element.removeEventListener('wheel', onWheel)
  }, [])

  // 以宽高同时约束计算格子大小，v0.5 的 72×46 大地图默认一屏可见
  const fitR = Math.min(
    (box.width - 24) / (FX * (MAP_COLS + 0.5)),
    (box.height - 20) / (1.5 * (MAP_ROWS - 1) + 2),
  )
  const R = clamp(fitR, 4.1, 30)
  const ox = (R * FX) / 2 + 10
  const oy = R + 10
  const vw = R * FX * (MAP_COLS + 0.5) + 20
  const vh = R * (1.5 * (MAP_ROWS - 1) + 2) + 20

  const point = (c: number, r: number): Pixel => ({ x: ox + R * FX * (c + 0.5 * (r & 1)), y: oy + R * 1.5 * r })

  const cities = Object.values(game.cities)
  const cityPoints = new Map(cities.map((city) => [city.id, point(city.hex.c, city.hex.r)]))
  const territory = useMemo(() => computeTerritory(cities), [game.cities])
  const legions = Object.values(game.legions)
  const visible = useMemo(() => visibleHexKeys(game, game.playerId), [game])
  const terrainImage = useMemo(
    () => renderTerrainImage(R, ox, oy, vw, vh),
    [R, ox, oy, vw, vh],
  )
  const territoryImage = useMemo(
    () => renderTerritoryImage(game, territory, R, ox, oy, vw, vh),
    [game, territory, R, ox, oy, vw, vh],
  )
  const fogImage = useMemo(
    () => renderFogImage(game.fog, visible, R, ox, oy, vw, vh),
    [game.fog, visible, R, ox, oy, vw, vh],
  )
  const markerR = Math.max(4.6, Math.min(13, R * 0.5))
  const labelH = Math.max(9, Math.min(19, R * 0.64))
  const labelFont = Math.max(7.5, Math.min(11.5, R * 0.52))
  const showLabels = R >= 4.2

  const focus = { x: vw / 2, y: vh / 2 }
  const centerX = camera.cx >= 0 ? camera.cx : focus.x
  const centerY = camera.cy >= 0 ? camera.cy : focus.y

  const aspect = box.width / Math.max(1, box.height)
  const viewH = vh / camera.zoom
  const viewW = viewH * aspect
  const vbX = viewW >= vw ? (vw - viewW) / 2 : clamp(centerX - viewW / 2, 0, vw - viewW)
  const vbY = viewH >= vh ? (vh - viewH) / 2 : clamp(centerY - viewH / 2, 0, vh - viewH)

  // 66 座城的名称牌先做避让排布，再渲染；比逐城写死「下方」在密图里干净得多
  const cityLabels = layoutMapLabels(
    cities
      .filter((city) => cityIntelLevel(game, city, game.playerId, visible) !== 'unknown')
      .map((city) => {
        const p = cityPoints.get(city.id) ?? point(city.hex.c, city.hex.r)
        return {
          id: city.id,
          kind: 'city' as const,
          x: p.x,
          y: p.y,
          markerR,
          width: estimateTextWidth(city.name, labelFont) + 8,
          height: labelH,
        }
      }),
    { x: vbX, y: vbY, width: viewW, height: viewH },
  )
  const labelByCity = new Map(cityLabels.map((label) => [label.id, label]))

  const riverPaths = RIVERS.map((river) => {
    const points = river.map((hex) => point(hex.c, hex.r))
    if (points.length === 0) return ''
    let path = 'M ' + points[0].x + ' ' + points[0].y
    for (let i = 1; i < points.length - 1; i++) {
      const xc = (points[i].x + points[i + 1].x) / 2
      const yc = (points[i].y + points[i + 1].y) / 2
      path += ' Q ' + points[i].x + ' ' + points[i].y + ' ' + xc + ' ' + yc
    }
    const last = points[points.length - 1]
    path += ' L ' + last.x + ' ' + last.y
    return path
  })

  const roadPaths = ROAD_HEX_PATHS.map((path) => path.map((hex) => point(hex.c, hex.r)))

  const selectCity = (id: string | null) => {
    if (suppressClick.current) return
    onSelectCity(id)
  }

  return (
    <div className="hexmap-host" ref={hostRef}>
      <svg
        viewBox={vbX + ' ' + vbY + ' ' + viewW + ' ' + viewH}
        preserveAspectRatio="xMidYMid slice"
        role="img"
        aria-label="青岚大陆地图"
        onPointerDown={(event) => {
          if (event.button !== 0) return
          dragRef.current = { x: event.clientX, y: event.clientY, cx: centerX, cy: centerY, moved: false }
          // 先不捕获指针：pointerdown 一旦 setPointerCapture，随后的 click 会被重定向到 <svg>，
          // 城池 / 秘境节点就收不到点击。真正开始拖动时再捕获。
        }}
        onPointerMove={(event) => {
          const drag = dragRef.current
          if (!drag) return
          // 在 SVG 外松开时收不到 pointerup，用按钮状态兜底清掉拖拽
          if (event.buttons === 0) {
            dragRef.current = null
            return
          }
          const dx = event.clientX - drag.x
          const dy = event.clientY - drag.y
          if (!drag.moved) {
            if (Math.abs(dx) + Math.abs(dy) <= 4) return
            drag.moved = true
            event.currentTarget.setPointerCapture(event.pointerId)
          }
          setCamera({
            cx: drag.cx - (dx * viewW) / Math.max(1, box.width),
            cy: drag.cy - (dy * viewH) / Math.max(1, box.height),
            zoom: camera.zoom,
          })
        }}
        onPointerUp={() => {
          if (dragRef.current?.moved) {
            suppressClick.current = true
            setTimeout(() => {
              suppressClick.current = false
            }, 0)
          }
          dragRef.current = null
        }}
        onPointerCancel={() => {
          dragRef.current = null
        }}
      >
        <defs>
          <linearGradient id="map-fog" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#050806" stopOpacity="0" />
            <stop offset="1" stopColor="#050806" stopOpacity="0.66" />
          </linearGradient>
          <radialGradient id="map-vignette" cx="0.5" cy="0.5" r="0.72">
            <stop offset="0.55" stopColor="#000" stopOpacity="0" />
            <stop offset="1" stopColor="#000" stopOpacity="0.5" />
          </radialGradient>
        </defs>

        <image href={terrainImage} x={0} y={0} width={vw} height={vh} />

        <image href={territoryImage} x={0} y={0} width={vw} height={vh} />

        <rect
          x={0}
          y={0}
          width={vw}
          height={vh}
          fill="transparent"
          onClick={() => selectCity(null)}
          aria-label="取消选择"
        />

        {riverPaths.length > 0 ? (
          <g className="map-river">
            {riverPaths.map((riverPath, index) =>
              riverPath ? (
                <g key={'river-' + index}>
                  <path d={riverPath} fill="none" stroke="#123a49" strokeWidth={R * 0.34} strokeLinecap="round" strokeLinejoin="round" opacity={0.85} />
                  <path d={riverPath} fill="none" stroke="#2f6f82" strokeWidth={R * 0.1} strokeLinecap="round" strokeLinejoin="round" opacity={0.75} />
                </g>
              ) : null,
            )}
          </g>
        ) : null}

        <g className="map-roads">
          {roadPaths.map((path, index) => (
            <polyline
              key={'road-' + index}
              points={path.map((p) => p.x + ',' + p.y).join(' ')}
              fill="none"
              stroke="rgba(201,169,97,0.24)"
              strokeWidth={Math.max(1, R * 0.05)}
              strokeDasharray="5 5"
            />
          ))}
        </g>

        <g className="map-sites">
          {Object.values(game.sites).map((site) => {
            if (!game.fog?.[hexKey(site.hex)]) return null
            const p = point(site.hex.c, site.hex.r)
            const size = Math.max(3.4, R * 0.17)
            return (
              <g key={site.id} className="site-node">
                <title>{site.name + ' · ' + site.tier + ' 级'}</title>
                <rect
                  x={p.x - size}
                  y={p.y - size}
                  width={size * 2}
                  height={size * 2}
                  transform={'rotate(45 ' + p.x + ' ' + p.y + ')'}
                  fill={SITE_COLORS[site.kind] ?? '#c9a961'}
                  opacity={0.85}
                  stroke="rgba(5,9,7,.8)"
                  strokeWidth={1}
                />
              </g>
            )
          })}
        </g>

        <g className="map-dungeons">
          {Object.values(game.dungeons).map((dungeon) => {
            if (!game.fog?.[hexKey(dungeon.hex)]) return null
            const p = point(dungeon.hex.c, dungeon.hex.r)
            const size = Math.max(5, R * 0.26)
            const color = DUNGEON_TIER_COLORS[dungeon.tier - 1] ?? '#8a6fb0'
            return (
              <g
                key={dungeon.id}
                className="dungeon-node"
                style={{ cursor: onSelectDungeon ? 'pointer' : 'default' }}
                onClick={(event) => {
                  if (!onSelectDungeon) return
                  event.stopPropagation()
                  onSelectDungeon(dungeon.id)
                }}
              >
                <title>
                  {dungeon.name + ' · ' + dungeon.tier + ' 阶秘境' + (dungeon.cooldownUntilTurn > game.turn ? ' · 冷却中' : '')}
                </title>
                <circle cx={p.x} cy={p.y} r={size * 1.5} fill="rgba(5,9,7,.55)" stroke={color} strokeWidth={1} opacity={0.9} />
                <polygon
                  points={
                    p.x + ',' + (p.y - size) + ' ' + (p.x + size) + ',' + p.y + ' ' + p.x + ',' + (p.y + size) + ' ' + (p.x - size) + ',' + p.y
                  }
                  fill="none"
                  stroke={color}
                  strokeWidth={1.4}
                  opacity={0.95}
                />
                <text x={p.x} y={p.y + size * 0.34} textAnchor="middle" fontSize={Math.max(6, size * 0.8)} fill={color}>
                  {dungeon.tier}
                </text>
              </g>
            )
          })}
        </g>

        <image href={fogImage} x={0} y={0} width={vw} height={vh} className="map-fog" pointerEvents="none" />

        <g className="map-regions" pointerEvents="none">
          {REGIONS.map((region) => {
            const p = point(region.center.c, region.center.r)
            return (
              <text
                key={region.key}
                x={p.x}
                y={p.y + R * 0.4}
                textAnchor="middle"
                fontSize={Math.max(13, R * 1.15)}
                fill={region.color}
                opacity={0.2}
                letterSpacing={4}
              >
                {region.name}
              </text>
            )
          })}
        </g>

        <g className="map-supply" pointerEvents="none">
          {legions
            .filter((legion) => legion.factionId === game.playerId)
            .map((legion) => {
              const supply = legionSupplyView(game, legion)
              if (supply.path.length < 2) return null
              const supplyPoints = supply.path.map((hex) => point(hex.c, hex.r))
              const color = supply.status === 'cut' || supply.status === 'starving' ? '#c9705a' : '#6fd3a8'
              return (
                <g key={'supply-' + legion.id}>
                  <polyline
                    points={supplyPoints.map((p) => p.x + ',' + p.y).join(' ')}
                    fill="none"
                    stroke={color}
                    strokeOpacity={0.45}
                    strokeWidth={1.2}
                    strokeDasharray={supply.status === 'cut' ? '3 3' : '7 5'}
                  />
                  <circle
                    cx={supplyPoints[supplyPoints.length - 1].x}
                    cy={supplyPoints[supplyPoints.length - 1].y}
                    r={Math.max(2.5, R * 0.18)}
                    fill={color}
                    opacity={0.8}
                  />
                </g>
              )
            })}
        </g>

        <g className="map-legions">
          {legions.map((legion) => {
            const currentHex = legionCurrentHex(legion, game.turn)
            if (legion.factionId !== game.playerId && !visible.has(hexKey(currentHex))) return null
            const from = cityPoints.get(legion.fromCityId)
            const to = cityPoints.get(legion.targetCityId)
            if (!from || !to) return null
            const pathHexes = legion.path && legion.path.length >= 2 ? legion.path : []
            const points = pathHexes.length > 0 ? pathHexes.map((hex) => point(hex.c, hex.r)) : [from, to]
            const currentPoint = point(currentHex.c, currentHex.r)
            const index = Math.max(0, Math.min(points.length - 1, Math.floor(legion.pathIndex ?? 0)))
            const remaining = points.slice(index)
            const color = factionColor(game, legion.factionId)
            const flag = Math.max(12, R * 0.8)
            const x = currentPoint.x
            const y = currentPoint.y
            return (
              <g key={legion.id} className="legion-node">
                <title>
                  {factionName(game, legion.factionId) + ' 军团 → ' + (game.cities[legion.targetCityId]?.name ?? '') +
                    ' · ' + (legion.stance === 'intercept' ? '主动截击' : '行军') +
                    ' · 第 ' + (index + 1) + '/' + points.length + ' 格'}
                </title>
                <polyline
                  points={remaining.map((p) => p.x + ',' + p.y).join(' ')}
                  fill="none"
                  stroke={color}
                  strokeOpacity={0.3}
                  strokeWidth={1}
                  strokeDasharray="2 6"
                />
                <line x1={x + 6} y1={y - 2} x2={x + 6} y2={y - flag} stroke="#d8d3c4" strokeWidth={1.2} />
                <polygon
                  points={x + 6 + ',' + (y - flag) + ' ' + (x + 6 + flag * 0.8) + ',' + (y - flag + flag * 0.28) + ' ' + (x + 6) + ',' + (y - flag + flag * 0.56)}
                  fill={color}
                  opacity={0.92}
                />
                <circle cx={x + 6} cy={y - 2} r={2.6} fill={color} />
                {legion.stance === 'intercept' ? (
                  <circle cx={x + 6} cy={y - 2} r={flag * 0.42} fill="none" stroke={color} strokeWidth={0.8} strokeDasharray="2 2" opacity={0.8} />
                ) : null}
              </g>
            )
          })}
        </g>

        <g className="map-cities">
          {cities.map((city) => {
            const p = cityPoints.get(city.id)
            if (!p) return null
            const intel = cityIntelLevel(game, city, game.playerId, visible)
            const known = intel !== 'unknown'
            const color = known ? factionColor(game, city.owner) : '#4b554d'
            const selected = city.id === selectedCityId
            const ownCity = city.owner === game.playerId
            const label = labelByCity.get(city.id)
            return (
              <g
                key={city.id}
                className={'city-node' + (selected ? ' selected' : '')}
                onClick={(event) => {
                  event.stopPropagation()
                  selectCity(city.id)
                }}
              >
                <title>
                  {known
                    ? city.name +
                      ' · ' +
                      city.level +
                      ' 级 · ' +
                      factionName(game, city.owner) +
                      ' · 人口 ' +
                      Math.round(city.population) +
                      (ownCity ? ' · 点击进入城池' : intel === 'visible' ? ' · 点击查看敌情' : ' · 旧报，点击遣探')
                    : '未探明的城池 · 点击查看'}
                </title>
                {selected ? (
                  <>
                    <circle cx={p.x} cy={p.y} r={markerR + 11} fill="none" stroke="rgba(201,169,97,.55)" strokeWidth={1} strokeDasharray="3 4" />
                    <circle cx={p.x} cy={p.y} r={markerR + 5} fill="rgba(201,169,97,.1)" />
                  </>
                ) : null}
                {city.isCapital && known ? (
                  <circle cx={p.x} cy={p.y} r={markerR + 4} fill="none" stroke={color} strokeWidth={1} opacity={0.55} />
                ) : null}
                <circle cx={p.x} cy={p.y} r={markerR} fill="rgba(5,9,7,.88)" stroke={color} strokeWidth={1.6} opacity={known ? 1 : 0.55} />
                <rect
                  x={p.x - markerR * 0.35}
                  y={p.y - markerR * 0.35}
                  width={markerR * 0.7}
                  height={markerR * 0.7}
                  transform={'rotate(45 ' + p.x + ' ' + p.y + ')'}
                  fill={color}
                  opacity={known ? 0.9 : 0.4}
                />
                {showLabels && known && label ? (
                  <>
                    <rect
                      x={label.rect.x}
                      y={label.rect.y}
                      width={label.rect.w}
                      height={label.rect.h}
                      rx={2}
                      fill="rgba(4,8,6,.86)"
                      stroke="rgba(255,255,255,.07)"
                      strokeWidth={1}
                    />
                    <text
                      x={label.rect.x + label.rect.w / 2}
                      y={label.rect.y + label.rect.h * 0.72}
                      textAnchor="middle"
                      fontSize={labelFont}
                      fill="#e7e1d1"
                    >
                      {city.name}
                    </text>
                  </>
                ) : null}
              </g>
            )
          })}
        </g>

        <rect
          x={vw - R * FX * 2.6}
          y={0}
          width={R * FX * 2.6}
          height={vh}
          fill="url(#map-fog)"
          pointerEvents="none"
        />
        <text
          x={vw - R * 0.9}
          y={vh * 0.46}
          fontSize={Math.max(11, R * 0.55)}
          fill="rgba(122,164,186,.42)"
          transform={'rotate(90 ' + (vw - R * 0.9) + ' ' + (vh * 0.46) + ')'}
          letterSpacing={6}
        >
          无 尽 海 渊
        </text>
        <rect x={0} y={0} width={vw} height={vh} fill="url(#map-vignette)" pointerEvents="none" />
      </svg>

      <button
        type="button"
        className="map-reset"
        title="显示全图（双击地图也可复位）"
        onClick={() => setCamera({ cx: -1, cy: -1, zoom: 1 })}
      >
        全图
      </button>
      <div className="map-hint">滚轮缩放 · 拖拽平移</div>
    </div>
  )
}
