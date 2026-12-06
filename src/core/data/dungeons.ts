/**
 * 秘境点位表。加秘境 = 加一条数据；难度与奖励由 tier 统一推导，掉落材料类别由 lootKind 决定。
 * 秘境不参与行军：按「所选城池到秘境」的寻路距离判定可达（v0.3 改为真实路径代价）。
 */
import type { Dungeon, DungeonId, HexCoord, MaterialKind } from '../types'
import { hexDistance } from '../hex'

export interface DungeonSeed {
  id: DungeonId
  name: string
  hex: HexCoord
  tier: 1 | 2 | 3 | 4 | 5
  /** 掉落材料类别：灵草 / 矿石 / 兽材 / 灵玉 / 遗物 */
  lootKind: MaterialKind
  desc: string
}

export const DUNGEON_SEEDS: DungeonSeed[] = [
  {
    id: 'd_luoxing',
    name: '落星涧',
    hex: { c: 20, r: 20 },
    tier: 1,
    lootKind: 'ore',
    desc: '天外陨星砸出的深涧，涧底散落星尘铁屑，练气弟子结伴即可入。',
  },
  {
    id: 'd_lingxu',
    name: '灵墟',
    hex: { c: 17, r: 9 },
    tier: 2,
    lootKind: 'herb',
    desc: '上古小宗门遗址，护山大阵只剩残光，灵材在断壁间自生自灭。',
  },
  {
    id: 'd_wangu',
    name: '万骨窟',
    hex: { c: 37, r: 27 },
    tier: 2,
    lootKind: 'beast',
    desc: '兽骨堆成的洞窟，骨中凝着兽血精华，万兽谷视之为禁地。',
  },
  {
    id: 'd_hanyuan',
    name: '寒渊',
    hex: { c: 26, r: 2 },
    tier: 3,
    lootKind: 'jade',
    desc: '极北冰隙，寒气能冻住灵力。渊底有玄冰玄材，也有冻僵的高阶妖兽。',
  },
  {
    id: 'd_tianji',
    name: '天机阁',
    hex: { c: 53, r: 16 },
    tier: 4,
    lootKind: 'relic',
    desc: '悬于海崖的残阁，机关千年未停。传闻阁中藏着一整座地宝库。',
  },
  {
    id: 'd_jiuyou',
    name: '九幽渡',
    hex: { c: 55, r: 36 },
    tier: 5,
    lootKind: 'relic',
    desc: '阴阳交界的古渡口，渡船不载活人。敢入者或得天生灵材，或再无归途。',
  },
  {
    id: 'd_huoyan',
    name: '火狱',
    hex: { c: 51, r: 11 },
    tier: 3,
    lootKind: 'ore',
    desc: '火山腹地的熔岩洞，赤霄阁的弃徒在此炼器，炉火三百年未熄。',
  },
  {
    id: 'd_canggu',
    name: '苍梧古树',
    hex: { c: 28, r: 37 },
    tier: 3,
    lootKind: 'herb',
    desc: '一株枯死又复生的万年古树，树心空腔里长满九叶灵芝。',
  },
  {
    id: 'd_guixu',
    name: '归墟',
    hex: { c: 55, r: 24 },
    tier: 4,
    lootKind: 'jade',
    desc: '海渊尽头的无底漩涡，传闻整座仙宫的玉库都沉在下面。',
  },
  {
    id: 'd_wushen',
    name: '巫神禁地',
    hex: { c: 7, r: 36 },
    tier: 3,
    lootKind: 'beast',
    desc: '巫族祖灵沉睡的密林，蛊兽环伺。没有大巫祝的许可，入者必死。',
  },
]

/** 秘境冷却（回合） */
export const DUNGEON_COOLDOWN = 3
/** 城池到秘境的寻路代价上限（约 9–12 格平地） */
export const DUNGEON_RANGE = 14
/** 每队最多弟子数 */
export const DUNGEON_MAX_PARTY = 3

/** 难度：队伍战力与难度比值决定成功率 */
export const DUNGEON_DIFFICULTY: Record<number, number> = { 1: 60, 2: 240, 3: 900, 4: 3200, 5: 12000 }

export function dungeonDifficulty(tier: number): number {
  return DUNGEON_DIFFICULTY[tier] ?? 60
}

/** 成功奖励的灵石 */
export function dungeonStone(tier: number): number {
  return Math.round(250 * Math.pow(tier, 1.6))
}

/** 参战弟子获得的修为 */
export function dungeonExp(tier: number): number {
  return 180 * tier
}

/** 成功掉落的材料份数 */
export function dungeonMaterialAmount(tier: number): number {
  return 1 + (tier >= 3 ? 1 : 0) + (tier >= 5 ? 1 : 0)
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
      lootKind: seed.lootKind,
      cooldownUntilTurn: 0,
      clears: 0,
    }
  }
  return record
}

export function dungeonSeedOf(id: DungeonId): DungeonSeed | null {
  return DUNGEON_SEEDS.find((seed) => seed.id === id) ?? null
}
