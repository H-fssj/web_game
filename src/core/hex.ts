/**
 * 六边形网格数学（pointy-top，odd-r 偏移坐标）。
 * 与 mockups/01_map.html 的 px() 完全一致，保证设计稿与实现同构。
 */
import type { HexCoord } from './types'

export const HEX_DIRECTIONS_EVEN: readonly HexCoord[] = [
  { c: 1, r: 0 },
  { c: 0, r: -1 },
  { c: -1, r: -1 },
  { c: -1, r: 0 },
  { c: -1, r: 1 },
  { c: 0, r: 1 },
]

export const HEX_DIRECTIONS_ODD: readonly HexCoord[] = [
  { c: 1, r: 0 },
  { c: 1, r: -1 },
  { c: 0, r: -1 },
  { c: -1, r: 0 },
  { c: 0, r: 1 },
  { c: 1, r: 1 },
]

export function hexKey(h: HexCoord): string {
  return h.c + ',' + h.r
}

export function sameHex(a: HexCoord, b: HexCoord): boolean {
  return a.c === b.c && a.r === b.r
}

export function hexNeighbors(h: HexCoord): HexCoord[] {
  const dirs = (h.r & 1) === 1 ? HEX_DIRECTIONS_ODD : HEX_DIRECTIONS_EVEN
  return dirs.map((d) => ({ c: h.c + d.c, r: h.r + d.r }))
}

interface Cube {
  x: number
  y: number
  z: number
}

export function toCube(h: HexCoord): Cube {
  const x = h.c - (h.r - (h.r & 1)) / 2
  const z = h.r
  return { x, y: -x - z, z }
}

export function fromCube(c: Cube): HexCoord {
  const r = c.z
  const cCol = c.x + (r - (r & 1)) / 2
  return { c: cCol, r }
}

export function hexDistance(a: HexCoord, b: HexCoord): number {
  const ca = toCube(a)
  const cb = toCube(b)
  return (Math.abs(ca.x - cb.x) + Math.abs(ca.y - cb.y) + Math.abs(ca.z - cb.z)) / 2
}

/** 以 center 为中心、半径 radius 内的所有格（含 center） */
export function hexesWithin(center: HexCoord, radius: number): HexCoord[] {
  const out: HexCoord[] = []
  const c0 = toCube(center)
  for (let dx = -radius; dx <= radius; dx++) {
    for (let dy = Math.max(-radius, -dx - radius); dy <= Math.min(radius, -dx + radius); dy++) {
      const dz = -dx - dy
      out.push(fromCube({ x: c0.x + dx, y: c0.y + dy, z: c0.z + dz }))
    }
  }
  return out
}

function cubeRound(x: number, y: number, z: number): Cube {
  let rx = Math.round(x)
  let ry = Math.round(y)
  let rz = Math.round(z)
  const dx = Math.abs(rx - x)
  const dy = Math.abs(ry - y)
  const dz = Math.abs(rz - z)
  if (dx > dy && dx > dz) rx = -ry - rz
  else if (dy > dz) ry = -rx - rz
  else rz = -rx - ry
  return { x: rx, y: ry, z: rz }
}

/** 两格之间的直线（含首尾），用于绘制行军路线 */
export function hexLine(a: HexCoord, b: HexCoord): HexCoord[] {
  const n = hexDistance(a, b)
  if (n === 0) return [a]
  const ca = toCube(a)
  const cb = toCube(b)
  const out: HexCoord[] = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const x = ca.x + (cb.x - ca.x) * t
    const y = ca.y + (cb.y - ca.y) * t
    const z = ca.z + (cb.z - ca.z) * t
    out.push(fromCube(cubeRound(x, y, z)))
  }
  return out
}

export interface Pixel {
  x: number
  y: number
}

export function hexToPixel(h: HexCoord, size: number): Pixel {
  const x = size * Math.sqrt(3) * (h.c + 0.5 * (h.r & 1))
  const y = size * 1.5 * h.r
  return { x, y }
}

/** 生成 SVG polygon 的 points 字符串 */
export function hexPolygonPoints(p: Pixel, size: number): string {
  const pts: string[] = []
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 30)
    pts.push((p.x + size * Math.cos(angle)).toFixed(2) + ',' + (p.y + size * Math.sin(angle)).toFixed(2))
  }
  return pts.join(' ')
}

/** 网格整体尺寸（用于自适配缩放） */
export function gridSize(cols: number, rows: number, size: number): { width: number; height: number } {
  return {
    width: size * Math.sqrt(3) * (cols + 0.5),
    height: size * (1.5 * (rows - 1) + 2),
  }
}
