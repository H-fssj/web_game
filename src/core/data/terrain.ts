/**
 * 地形表。颜色取自效果图 v1 的调色板，渲染层不再硬编码颜色。
 */
import type { TerrainKey } from '../types'

export interface TerrainDef {
  key: TerrainKey
  name: string
  /** 地图填充色 */
  fill: string
  /** 图例色块 */
  legend: string
  /** 移动消耗（回合/格），不可通行时忽略 */
  moveCost: number
  passable: boolean
  /** 粮食产出修正 */
  foodPct: number
  /** 修炼速度修正 */
  cultPct: number
  /** 守城加成 */
  defensePct: number
  desc: string
}

export const TERRAINS: Record<TerrainKey, TerrainDef> = {
  plain: { key: 'plain', name: '平原', fill: '#4a5238', legend: '#3b4430', moveCost: 1, passable: true, foodPct: 0.1, cultPct: 0, defensePct: 0, desc: '沃野千里，粮产 +10%' },
  forest: { key: 'forest', name: '巨木森林', fill: '#27442f', legend: '#22382a', moveCost: 1.5, passable: true, foodPct: 0, cultPct: 0, defensePct: 0.1, desc: '古木参天，守军 +10%' },
  mountain: { key: 'mountain', name: '山地', fill: '#5c5847', legend: '#4b4738', moveCost: 2, passable: true, foodPct: -0.2, cultPct: 0.2, defensePct: 0.2, desc: '灵气汇聚，修炼 +20%，粮产 -20%' },
  lake: { key: 'lake', name: '巨湖', fill: '#1d4f60', legend: '#1a3b48', moveCost: 2, passable: true, foodPct: 0.1, cultPct: 0, defensePct: 0, desc: '水泽之利，粮产 +10%' },
  snow: { key: 'snow', name: '雪原', fill: '#6a7278', legend: '#4d545a', moveCost: 2, passable: true, foodPct: -0.3, cultPct: 0.1, defensePct: 0, desc: '苦寒之地，修炼 +10%，粮产 -30%' },
  peak: { key: 'peak', name: '通天峰', fill: '#7a6b4e', legend: '#5b5344', moveCost: 2, passable: true, foodPct: -0.4, cultPct: 0.6, defensePct: 0.3, desc: '直通云霄，修炼 +60%，粮产 -40%' },
  swamp: { key: 'swamp', name: '毒瘴林', fill: '#43315c', legend: '#352b46', moveCost: 2, passable: true, foodPct: -0.2, cultPct: 0, defensePct: -0.1, desc: '瘴气弥漫，粮产 -20%，守军 -10%' },
  beastplain: { key: 'beastplain', name: '巨兽平原', fill: '#5a4c2c', legend: '#5b5344', moveCost: 1, passable: true, foodPct: -0.1, cultPct: 0, defensePct: 0, desc: '妖兽出没，粮产 -10%' },
  abyss: { key: 'abyss', name: '无尽海渊', fill: '#0a2233', legend: '#0c1e2b', moveCost: 99, passable: false, foodPct: 0, cultPct: 0, defensePct: 0, desc: '凡俗不可渡' },
}

export const TERRAIN_KEYS = Object.keys(TERRAINS) as TerrainKey[]
