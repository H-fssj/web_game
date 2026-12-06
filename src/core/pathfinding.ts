/**
 * 六边形加权寻路。
 *
 * v0.3 用真实地形代价替代 v0.2 的直线距离：
 * - 平原 1、森林/丘陵/灵脉 1.5、雪原/荒漠/渡口/古战场 2、山地 2.5、沼泽/火山 3；
 * - 山峰、湖泊、河流、海渊不可通行；
 * - 每回合移动点 6，行军回合 = ceil(路径代价 / 6)。
 *
 * 地图是静态的，因此所有路径按「起点 → 终点」缓存，AI 每回合的大量查询不会重复 Dijkstra。
 */
import type { HexCoord } from './types'
import { hexDistance, hexKey, hexNeighbors } from './hex'
import { MAP_COLS, MAP_ROWS, terrainAtHex } from './data/map'
import { TERRAINS } from './data/terrain'

export const LEGION_MOVE_POINTS = 6

export interface PathResult {
  path: HexCoord[]
  /** 路径总地形代价（移动点） */
  cost: number
  /** 行军回合数，最少 1 */
  turns: number
  reachable: boolean
}

interface QueueNode {
  hex: HexCoord
  cost: number
  /** A* 优先级 = 已付代价 + 直线启发；缺省时按 cost 比较 */
  priority?: number
}

function priorityOf(node: QueueNode): number {
  return node.priority ?? node.cost
}

class MinHeap {
  private items: QueueNode[] = []

  get size(): number {
    return this.items.length
  }

  push(node: QueueNode): void {
    this.items.push(node)
    let index = this.items.length - 1
    while (index > 0) {
      const parent = (index - 1) >> 1
      if (priorityOf(this.items[parent]) <= priorityOf(this.items[index])) break
      ;[this.items[parent], this.items[index]] = [this.items[index], this.items[parent]]
      index = parent
    }
  }

  pop(): QueueNode | null {
    if (this.items.length === 0) return null
    const top = this.items[0]
    const last = this.items.pop() as QueueNode
    if (this.items.length === 0) return top
    this.items[0] = last
    let index = 0
    for (;;) {
      const left = index * 2 + 1
      const right = left + 1
      let smallest = index
      if (left < this.items.length && priorityOf(this.items[left]) < priorityOf(this.items[smallest])) smallest = left
      if (right < this.items.length && priorityOf(this.items[right]) < priorityOf(this.items[smallest])) smallest = right
      if (smallest === index) break
      ;[this.items[smallest], this.items[index]] = [this.items[index], this.items[smallest]]
      index = smallest
    }
    return top
  }
}

const pathCache = new Map<string, PathResult>()

function cacheKey(from: HexCoord, to: HexCoord): string {
  return from.c + ',' + from.r + '>' + to.c + ',' + to.r
}

function inBounds(hex: HexCoord): boolean {
  return hex.c >= 0 && hex.c < MAP_COLS && hex.r >= 0 && hex.r < MAP_ROWS
}

function stepAllowed(hex: HexCoord): boolean {
  if (!inBounds(hex)) return false
  return TERRAINS[terrainAtHex(hex)].passable
}

function stepCost(hex: HexCoord): number {
  return TERRAINS[terrainAtHex(hex)].moveCost
}

function turnsForCost(cost: number): number {
  return Math.max(1, Math.ceil(cost / LEGION_MOVE_POINTS))
}

/**
 * 加权最短路。不可达时返回 reachable=false，调用方必须拒绝出兵。
 * 终点若不可通行（例如秘境落在山峰），允许走到相邻可通行格再「进入」。
 */
export function findPath(from: HexCoord, to: HexCoord): PathResult {
  const key = cacheKey(from, to)
  const cached = pathCache.get(key)
  if (cached) return cached
  const reverse = pathCache.get(cacheKey(to, from))
  if (reverse) {
    const mirrored: PathResult = {
      path: [...reverse.path].reverse(),
      cost: reverse.cost,
      turns: reverse.turns,
      reachable: reverse.reachable,
    }
    pathCache.set(key, mirrored)
    return mirrored
  }

  if (from.c === to.c && from.r === to.r) {
    const same: PathResult = { path: [{ ...from }], cost: 0, turns: 1, reachable: true }
    pathCache.set(key, same)
    return same
  }
  if (!stepAllowed(from)) {
    const blocked: PathResult = { path: [], cost: Number.POSITIVE_INFINITY, turns: 0, reachable: false }
    pathCache.set(key, blocked)
    return blocked
  }

  const target = stepAllowed(to) ? to : null
  const startKey = hexKey(from)
  const best = new Map<string, number>([[startKey, 0]])
  const previous = new Map<string, HexCoord>()
  const heap = new MinHeap()
  heap.push({ hex: from, cost: 0, priority: hexDistance(from, to) })
  let found: HexCoord | null = null

  while (heap.size > 0) {
    const node = heap.pop()
    if (!node) break
    const nodeKey = hexKey(node.hex)
    if ((best.get(nodeKey) ?? Number.POSITIVE_INFINITY) < node.cost) continue
    if (target && node.hex.c === target.c && node.hex.r === target.r) {
      found = node.hex
      break
    }
    if (!target && hexDistance(node.hex, to) <= 1) {
      found = node.hex
      break
    }
    for (const neighbor of hexNeighbors(node.hex)) {
      if (!stepAllowed(neighbor)) continue
      const nextCost = node.cost + stepCost(neighbor)
      const neighborKey = hexKey(neighbor)
      if (nextCost >= (best.get(neighborKey) ?? Number.POSITIVE_INFINITY)) continue
      best.set(neighborKey, nextCost)
      previous.set(neighborKey, node.hex)
      heap.push({ hex: neighbor, cost: nextCost, priority: nextCost + hexDistance(neighbor, to) })
    }
  }

  if (!found) {
    const blocked: PathResult = { path: [], cost: Number.POSITIVE_INFINITY, turns: 0, reachable: false }
    pathCache.set(key, blocked)
    return blocked
  }

  const path: HexCoord[] = []
  let cursor: HexCoord | undefined = found
  let guard = 0
  while (cursor && guard < MAP_COLS * MAP_ROWS) {
    guard += 1
    path.unshift({ ...cursor })
    if (cursor.c === from.c && cursor.r === from.r) break
    cursor = previous.get(hexKey(cursor))
  }
  if (target && found.c === target.c && found.r === target.r) {
    // 终点已在 path 中
  } else if (target) {
    // 理论上不会发生
    path.push({ ...target })
  }

  const cost = best.get(hexKey(found)) ?? hexDistance(from, to)
  const result: PathResult = {
    path,
    cost,
    turns: turnsForCost(cost),
    reachable: true,
  }
  pathCache.set(key, result)
  return result
}

export function travelTurns(from: HexCoord, to: HexCoord): number {
  return findPath(from, to).turns
}

export function travelCost(from: HexCoord, to: HexCoord): number {
  return findPath(from, to).cost
}

/** 军团路径（含起点与终点）；不可达时返回空数组 */
export function legionPath(from: HexCoord, to: HexCoord): HexCoord[] {
  return findPath(from, to).path
}

/** 路径上的地形风险格数，用于行军损耗 */
export function pathHazardTiles(path: HexCoord[]): number {
  let count = 0
  for (const hex of path) {
    if (TERRAINS[terrainAtHex(hex)].hazard > 0) count += 1
  }
  return count
}

/** 路径上出现过的地形，用于战报与调试 */
export function pathTerrainSummary(path: HexCoord[]): string[] {
  const names: string[] = []
  for (const hex of path) {
    const name = TERRAINS[terrainAtHex(hex)].name
    if (!names.includes(name)) names.push(name)
  }
  return names
}

/** 测试/调试：清空路径缓存 */
export function clearPathCache(): void {
  pathCache.clear()
}

