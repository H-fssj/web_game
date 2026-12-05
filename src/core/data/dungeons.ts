/**
 * 秘境点位表。加秘境 = 加一条数据；难度与奖励由 tier 统一推导。
 * 秘境不参与行军：按「所选城池到秘境」的直线距离判定可达（v0.2 简化，见 docs/08 A10）。
 */
import type { Dungeon, DungeonId, HexCoord } from '../types'
import { hexDistance } from '../hex'

export interface DungeonSeed {
  id: DungeonId
  name: string
  hex: HexCoord
  tier: 1 | 2 | 3 | 4 | 5
  desc: string
}

export const DUNGEON_SEEDS: DungeonSeed[] = [
  {
    id: 'd_luoxing',
    name: '落星涧',
    hex: { c: 3, r: 8 },
    tier: 1,
    desc: '天外陨星砸出的深涧，涧底散落星尘铁屑，练气弟子结伴即可入。',
  },
  {
    id: 'd_lingxu',
    name: '灵墟',
    hex: { c: 12, r: 5 },
    tier: 2,
    desc: '上古小宗门遗址，护山大阵只剩残光，灵材在断壁间自生自灭。',
  },
  {
    id: 'd_wangu',
    name: '万骨窟',
    hex: { c: 18, r: 16 },
    tier: 2,
    desc: '兽骨堆成的洞窟，骨中凝着兽血精华，万兽谷视之为禁地。',
  },
  {
    id: 'd_hanyuan',
    name: '寒渊',
    hex: { c: 26, r: 5 },
    tier: 3,
    desc: '极北冰隙，寒气能冻住灵力。渊底有玄冰玄材，也有冻僵的高阶妖兽。',
  },
  {
    id: 'd_tianji',
    name: '天机阁',
    hex: { c: 30, r: 11 },
    tier: 4,
    desc: '悬于海崖的残阁，机关千年未停。传闻阁中藏着一整座地宝库。',
  },
  {
    id: 'd_jiuyou',
    name: '九幽渡',
    hex: { c: 29, r: 21 },
    tier: 5,
    desc: '阴阳交界的古渡口，渡船不载活人。敢入者或得天生灵材，或再无归途。',
  },
]

export const DUNGEON_COOLDOWN = 3
/** 城池到秘境的直线距离上限 */
export const DUNGEON_RANGE = 6
/** 每队最多弟子数 */
export const DUNGEON_MAX_PARTY = 3

/** 难度：队伍战力与难度比值决定成功率 */
export const DUNGEON_DIFFICULTY: Record<number, number> = { 1: 60, 2: 240, 3: 900, 4: 3200, 5: 12000 }

export function dungeonDifficulty(tier: number): number {
  return DUNGEON_DIFFICULTY[tier] ?? 60
}

/** 成功奖励的灵石 */
export function dungeonStone(tier: number): number {
  return Math.round(200 * Math.pow(tier, 1.6))
}

/** 参战弟子获得的修为 */
export function dungeonExp(tier: number): number {
  return 180 * tier
}

export function dungeonDistance(dungeon: Dungeon, hex: HexCoord): number {
  return hexDistance(dungeon.hex, hex)
}

/** 新建一局用的秘境表；迁移旧档时也调用它补齐 */
export function createDungeons(): Record<DungeonId, Dungeon> {
  const record: Record<DungeonId, Dungeon> = {}
  for (const seed of DUNGEON_SEEDS) {
    record[seed.id] = {
      id: seed.id,
      name: seed.name,
      hex: { ...seed.hex },
      tier: seed.tier,
      cooldownUntilTurn: 0,
      clears: 0,
    }
  }
  return record
}

export function dungeonSeedOf(id: DungeonId): DungeonSeed | null {
  return DUNGEON_SEEDS.find((seed) => seed.id === id) ?? null
}
