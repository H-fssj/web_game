/** 领土染色：每格归属最近的自有城池（半径 2 内），重叠时取更近者 */
import type { City, FactionId } from '../core/types'
import { hexDistance, hexKey, hexesWithin } from '../core/hex'
import { MAP_COLS, MAP_ROWS } from '../core/data/map'

export interface TerritoryTile {
  key: string
  c: number
  r: number
  owner: FactionId
}

export const TERRITORY_RADIUS = 2

export function computeTerritory(cities: City[]): TerritoryTile[] {
  const best = new Map<string, { owner: FactionId; distance: number }>()
  for (const city of cities) {
    if (!city.owner) continue
    for (const hex of hexesWithin(city.hex, TERRITORY_RADIUS)) {
      if (hex.c < 0 || hex.c >= MAP_COLS || hex.r < 0 || hex.r >= MAP_ROWS) continue
      const key = hexKey(hex)
      const distance = hexDistance(city.hex, hex)
      const existing = best.get(key)
      if (!existing || distance < existing.distance) best.set(key, { owner: city.owner, distance })
    }
  }
  return [...best.entries()].map(([key, value]) => {
    const [c, r] = key.split(',').map(Number)
    return { key, c, r, owner: value.owner }
  })
}
