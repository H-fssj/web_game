/**
 * 地形表。颜色取自效果图 v1 的调色板，渲染层不再硬编码颜色。
 *
 * v0.3：地形从 9 种扩到 16 种，并真正参与规则：
 * - moveCost 进入寻路，决定行军回合；
 * - passable=false 的地形（山峰/湖泊/河流/海渊）不可通行；
 * - river 只能通过 ford（渡口）跨过；
 * - hazard 是行军损耗概率（每格），沼泽/荒漠/火山/雪原会掉凡兵；
 * - foodPct / cultPct / defensePct 进入城池经济与守城。
 */
import type { TerrainKey } from '../types'

export interface TerrainDef {
  key: TerrainKey
  name: string
  /** 地图填充色 */
  fill: string
  /** 图例色块 */
  legend: string
  /** 移动消耗（移动点/格），不可通行时忽略 */
  moveCost: number
  passable: boolean
  /** 粮食产出修正 */
  foodPct: number
  /** 修炼速度修正 */
  cultPct: number
  /** 守城加成 */
  defensePct: number
  /** 地形带来的灵石产出（城池落在此地形时） */
  stoneFlat: number
  /** 每格行军损耗概率（0.01 = 1% 凡兵） */
  hazard: number
  desc: string
}

export const TERRAINS: Record<TerrainKey, TerrainDef> = {
  plain: {
    key: 'plain',
    name: '平原',
    fill: '#4a5238',
    legend: '#3b4430',
    moveCost: 1,
    passable: true,
    foodPct: 0.1,
    cultPct: 0,
    defensePct: 0,
    stoneFlat: 0,
    hazard: 0,
    desc: '沃野千里，粮产 +10%，行军畅通',
  },
  forest: {
    key: 'forest',
    name: '巨木森林',
    fill: '#27442f',
    legend: '#22382a',
    moveCost: 1.5,
    passable: true,
    foodPct: 0,
    cultPct: 0,
    defensePct: 0.1,
    stoneFlat: 0,
    hazard: 0,
    desc: '古木参天，守军 +10%，行军稍缓',
  },
  hill: {
    key: 'hill',
    name: '丘陵',
    fill: '#4f5138',
    legend: '#44462f',
    moveCost: 1.5,
    passable: true,
    foodPct: -0.05,
    cultPct: 0.05,
    defensePct: 0.15,
    stoneFlat: 10,
    hazard: 0,
    desc: '起伏丘陵，守军 +15%，灵石 +10/年',
  },
  mountain: {
    key: 'mountain',
    name: '山地',
    fill: '#5c5847',
    legend: '#4b4738',
    moveCost: 2.5,
    passable: true,
    foodPct: -0.2,
    cultPct: 0.2,
    defensePct: 0.2,
    stoneFlat: 20,
    hazard: 0,
    desc: '灵气汇聚，修炼 +20%，守军 +20%，粮产 −20%',
  },
  peak: {
    key: 'peak',
    name: '通天峰',
    fill: '#7a6b4e',
    legend: '#5b5344',
    moveCost: 99,
    passable: false,
    foodPct: -0.4,
    cultPct: 0.6,
    defensePct: 0.3,
    stoneFlat: 0,
    hazard: 0,
    desc: '直通云霄，凡人不可攀越；山门若立于此，修炼 +60%',
  },
  lake: {
    key: 'lake',
    name: '巨湖',
    fill: '#1d4f60',
    legend: '#1a3b48',
    moveCost: 99,
    passable: false,
    foodPct: 0.1,
    cultPct: 0,
    defensePct: 0,
    stoneFlat: 0,
    hazard: 0,
    desc: '水泽浩渺，舟船可渡、行军不可；湖畔粮产 +10%',
  },
  river: {
    key: 'river',
    name: '河流',
    fill: '#1a4a5c',
    legend: '#2f6f82',
    moveCost: 99,
    passable: false,
    foodPct: 0,
    cultPct: 0,
    defensePct: 0,
    stoneFlat: 0,
    hazard: 0,
    desc: '天堑横断，只能在渡口过河',
  },
  ford: {
    key: 'ford',
    name: '渡口',
    fill: '#2f6f82',
    legend: '#5c9fb0',
    moveCost: 2,
    passable: true,
    foodPct: 0.05,
    cultPct: 0,
    defensePct: -0.05,
    stoneFlat: 0,
    hazard: 0,
    desc: '河流浅滩，守军 −5%；兵家必争之地',
  },
  swamp: {
    key: 'swamp',
    name: '毒瘴沼泽',
    fill: '#43315c',
    legend: '#352b46',
    moveCost: 3,
    passable: true,
    foodPct: -0.25,
    cultPct: 0,
    defensePct: -0.1,
    stoneFlat: 0,
    hazard: 0.01,
    desc: '瘴气弥漫，粮产 −25%，守军 −10%，行军损兵',
  },
  desert: {
    key: 'desert',
    name: '荒沙大漠',
    fill: '#6b5b3a',
    legend: '#5a4b30',
    moveCost: 2,
    passable: true,
    foodPct: -0.35,
    cultPct: -0.1,
    defensePct: 0,
    stoneFlat: 30,
    hazard: 0.008,
    desc: '黄沙千里，粮产 −35%，修炼 −10%，行军损兵；沙下有矿',
  },
  snow: {
    key: 'snow',
    name: '雪原',
    fill: '#6a7278',
    legend: '#4d545a',
    moveCost: 2,
    passable: true,
    foodPct: -0.3,
    cultPct: 0.1,
    defensePct: 0,
    stoneFlat: 0,
    hazard: 0.005,
    desc: '苦寒之地，修炼 +10%，粮产 −30%，行军损兵',
  },
  volcano: {
    key: 'volcano',
    name: '地火火山',
    fill: '#6b3024',
    legend: '#8a3a28',
    moveCost: 3,
    passable: true,
    foodPct: -0.4,
    cultPct: 0.4,
    defensePct: 0.1,
    stoneFlat: 60,
    hazard: 0.012,
    desc: '地火奔涌，修炼 +40%，灵石 +60/年，行军损兵',
  },
  beastplain: {
    key: 'beastplain',
    name: '巨兽平原',
    fill: '#5a4c2c',
    legend: '#5b5344',
    moveCost: 1.5,
    passable: true,
    foodPct: -0.1,
    cultPct: 0,
    defensePct: 0,
    stoneFlat: 0,
    hazard: 0.005,
    desc: '妖兽出没，粮产 −10%，行军有风险',
  },
  spiritvein: {
    key: 'spiritvein',
    name: '灵脉之地',
    fill: '#2f5a4a',
    legend: '#3f7a62',
    moveCost: 1.5,
    passable: true,
    foodPct: 0.05,
    cultPct: 0.3,
    defensePct: 0.05,
    stoneFlat: 50,
    hazard: 0,
    desc: '地脉灵气喷涌，修炼 +30%，灵石 +50/年；兵家必争',
  },
  ruin: {
    key: 'ruin',
    name: '古战场',
    fill: '#4a4038',
    legend: '#5c5045',
    moveCost: 2,
    passable: true,
    foodPct: -0.15,
    cultPct: 0.15,
    defensePct: 0.05,
    stoneFlat: 20,
    hazard: 0.006,
    desc: '上古大战遗址，修炼 +15%，偶有遗物出土',
  },
  abyss: {
    key: 'abyss',
    name: '无尽海渊',
    fill: '#0a2233',
    legend: '#0c1e2b',
    moveCost: 99,
    passable: false,
    foodPct: 0,
    cultPct: 0,
    defensePct: 0,
    stoneFlat: 0,
    hazard: 0,
    desc: '凡俗不可渡',
  },
}

export const TERRAIN_KEYS = Object.keys(TERRAINS) as TerrainKey[]

/** 不可通行地形，地图生成与寻路共用 */
export const IMPASSABLE_TERRAINS: TerrainKey[] = TERRAIN_KEYS.filter((key) => !TERRAINS[key].passable)

/** 会造成行军损耗的地形 */
export const HAZARD_TERRAINS: TerrainKey[] = TERRAIN_KEYS.filter((key) => TERRAINS[key].hazard > 0)

export function terrainHazard(key: TerrainKey): number {
  return TERRAINS[key]?.hazard ?? 0
}

export function terrainMoveCost(key: TerrainKey): number {
  return TERRAINS[key]?.moveCost ?? 99
}
