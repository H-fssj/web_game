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
  // v0.5：东海 / 南荒 / 边陲新增秘境
  {
    id: 'd_taixu',
    name: '太虚幻境',
    hex: { c: 66, r: 12 },
    tier: 3,
    lootKind: 'jade',
    desc: '东海潮眼之下的一座倒悬道宫，廊柱上刻着尚未发生的事。',
  },
  {
    id: 'd_xingpan',
    name: '星盘遗台',
    hex: { c: 68, r: 22 },
    tier: 4,
    lootKind: 'relic',
    desc: '天机阁废弃的上古星盘，盘面仍在缓慢转动，指针指向的不是星辰。',
  },
  {
    id: 'd_xuehe',
    name: '血河尸窟',
    hex: { c: 42, r: 44 },
    tier: 4,
    lootKind: 'beast',
    desc: '赤水河底的万人坑，血水千年不腐。血河宗的弟子在此炼刀。',
  },
  {
    id: 'd_nanming',
    name: '南溟林',
    hex: { c: 32, r: 44 },
    tier: 3,
    lootKind: 'herb',
    desc: '南荒尽头被海水漫过的巨木林，树根泡在咸水里，却长出最烈的灵草。',
  },
  {
    id: 'd_longmen',
    name: '龙门渊',
    hex: { c: 69, r: 30 },
    tier: 5,
    lootKind: 'ore',
    desc: '东海海沟最深处的龙门，渊壁嵌满龙骨与星铁。传说越过龙门者，可脱胎换骨。',
  },
  {
    id: 'd_zhenxing',
    name: '镇星矿墟',
    hex: { c: 58, r: 5 },
    tier: 2,
    lootKind: 'ore',
    desc: '断刃崖下被陨星砸开的矿墟，星铁与断剑混在一起，捡哪一块都要命。',
  },
  {
    id: 'd_huangquan',
    name: '黄泉古井',
    hex: { c: 8, r: 44 },
    tier: 4,
    lootKind: 'relic',
    desc: '西漠黄沙下的一口古井，井水是黑的。喝过的人都说看见了死去的亲人。',
  },
  {
    id: 'd_kunwu',
    name: '鲲墟',
    hex: { c: 50, r: 44 },
    tier: 5,
    lootKind: 'beast',
    desc: '一头搁浅千年的鲲的尸骸，骨腔里自成一界。金乌商盟的船队绕着它走。',
  },
  {
    id: 'd_duanren',
    name: '断刃剑冢',
    hex: { c: 56, r: 8 },
    tier: 2,
    lootKind: 'herb',
    desc: '断刃崖上的剑冢，十万柄断剑插在雪里。剑主们的执念比剑更锋利。',
  },
  {
    id: 'd_haishi',
    name: '海市蜃楼',
    hex: { c: 67, r: 33 },
    tier: 3,
    lootKind: 'jade',
    desc: '退潮时才出现的海上宫阙，卖的东西比金乌商盟还全，只是买主多半回不来。',
  },
  // v0.6：北溟 / 东溟 / 云州 / 南溟秘境
  {
    id: 'd_yunhai',
    name: '云海仙阙',
    hex: { c: 92, r: 14 },
    tier: 4,
    lootKind: 'jade',
    desc: '浮在云海之上的半座仙阙，云梯只有月圆之夜才会出现。',
  },
  {
    id: 'd_beiming',
    name: '北溟冰宫',
    hex: { c: 82, r: 4 },
    tier: 4,
    lootKind: 'herb',
    desc: '冰层下封着一座完整的宫殿，宫门上的锁孔还在等一把钥匙。',
  },
  {
    id: 'd_dongming',
    name: '东溟龙宫',
    hex: { c: 110, r: 30 },
    tier: 5,
    lootKind: 'relic',
    desc: '东溟海眼下的龙宫，珊瑚为柱、鲸骨为梁。龙已不在，宫里的东西还在。',
  },
  {
    id: 'd_yunzhou',
    name: '云州古战场',
    hex: { c: 94, r: 42 },
    tier: 3,
    lootKind: 'relic',
    desc: '云州高原上的旧战场，断戟与残旗埋在草里，夜里还能听见两军对喊。',
  },
  {
    id: 'd_nanming_gui',
    name: '南溟归墟',
    hex: { c: 54, r: 62 },
    tier: 5,
    lootKind: 'beast',
    desc: '南溟最深的海沟，海水在这里倒流。归墟之下，是另一片天。',
  },
  {
    id: 'd_zuyin',
    name: '祖灵禁地',
    hex: { c: 16, r: 62 },
    tier: 4,
    lootKind: 'beast',
    desc: '巫族祖灵沉睡的禁地，图腾柱围成一圈，圈内不许流血。',
  },
  {
    id: 'd_jinzhao',
    name: '金乌沉船',
    hex: { c: 104, r: 56 },
    tier: 3,
    lootKind: 'ore',
    desc: '金乌商盟三百年前沉没的宝船，船身半埋沙里，船舱里的星铁还没生锈。',
  },
  {
    id: 'd_wangyou',
    name: '望幽台',
    hex: { c: 76, r: 48 },
    tier: 4,
    lootKind: 'jade',
    desc: '云州黑风口上的高台，台面刻满看不懂的星图。站上去能看见自己的背影。',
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
