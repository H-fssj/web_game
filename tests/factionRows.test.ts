import { describe, expect, it } from 'vitest'
import { diplomacyRows, factionOverviewRows } from '@/core/selectors'
import { newGame } from './helpers'

describe('势力一览共用数据', () => {
  it('包含玩家在内的十二家势力，玩家行单独标记', () => {
    const game = newGame()
    const rows = factionOverviewRows(game)
    expect(rows).toHaveLength(12)
    const player = rows.find((row) => row.isPlayer)
    expect(player?.factionId).toBe(game.playerId)
    expect(player?.stance).toBe('neutral')
    expect(player?.relation).toBe(100)
    expect(player?.cities).toBeGreaterThan(0)
  })

  it('外交列表排除玩家，但仍与一览共用城数/战力口径', () => {
    const game = newGame()
    const all = factionOverviewRows(game)
    const diplo = diplomacyRows(game)
    expect(diplo).toHaveLength(11)
    expect(diplo.every((row) => !row.isPlayer)).toBe(true)
    for (const row of diplo) {
      const same = all.find((entry) => entry.factionId === row.factionId)
      expect(same?.cities).toBe(row.cities)
      expect(same?.power).toBe(row.power)
    }
  })
})
