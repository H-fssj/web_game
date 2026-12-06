import { describe, expect, it } from 'vitest'
import type { VictoryProgress } from '@/core/selectors'
import { victoryRows } from '@/ui/components/VictoryList'

function progress(overrides: Partial<VictoryProgress> = {}): VictoryProgress {
  return {
    conquest: { current: 4, total: 37 },
    hegemony: { current: 4, total: 37, leader: false, playerShare: 0.1, enabled: true },
    ritual: { immortalSeals: 0, immortalGoal: 9, blood: 0, bloodGoal: 9000 },
    ascension: { active: false, started: false, charId: null, charName: '—', remainingTurns: 0, complete: false },
    mandate: {
      owned: 4,
      total: 37,
      share: 0.11,
      averageLoyalty: 78,
      minLoyalty: 60,
      reputation: 30,
      eligible: false,
      goalShare: 0.5,
      goalAverage: 85,
      goalMin: 70,
      goalReputation: 80,
    },
    ...overrides,
  }
}

describe('胜利进度紧凑列表', () => {
  it('六条胜利线各自生成一行，顺序固定', () => {
    expect(victoryRows(progress()).map((row) => row.id)).toEqual([
      'hegemony',
      'conquest',
      'immortal',
      'blood',
      'ascension',
      'mandate',
    ])
  })

  it('关闭盟主线时状态为已关闭，并说明原因', () => {
    const row = victoryRows(progress({ hegemony: { ...progress().hegemony, enabled: false } }))[0]
    expect(row.status).toBe('已关闭')
    expect(row.note).toContain('铁血征服')
    expect(row.done).toBe(false)
  })

  it('飞升进行中显示姓名与剩余回合，且进度条不为零', () => {
    const row = victoryRows(
      progress({
        ascension: {
          active: true,
          started: true,
          charId: 'c1',
          charName: '白珩',
          remainingTurns: 2,
          complete: false,
        },
      }),
    )[4]
    expect(row.value).toContain('白珩')
    expect(row.value).toContain('剩 2 回合')
    expect(row.status).toBe('进行中')
    expect(row.progress).toBeGreaterThan(0)
    expect(row.progress).toBeLessThan(1)
  })

  it('万民归心达到条件时标记已达成', () => {
    const row = victoryRows(
      progress({
        mandate: { ...progress().mandate, eligible: true, share: 0.55, averageLoyalty: 90, minLoyalty: 80, reputation: 100 },
      }),
    )[5]
    expect(row.done).toBe(true)
    expect(row.status).toBe('已达成')
    expect(row.progress).toBeCloseTo(0.55)
  })
})
