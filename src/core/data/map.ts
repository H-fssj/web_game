/**
 * 青岚大陆的地图种子数据。
 *
 * 地形是**确定性生成**的（同一份代码永远得到同一张图），城池、资源点、河流、道路是手写坐标。
 * 想换一张图：改 MAP_SEED 或 terrainAt()；想加城：往 CITY_SEEDS 里加一条。
 */
import type { BuildingKey, CityLevel, CityId, FactionId, HexCoord, SiteKind, TerrainKey } from '../types'
import { hexDistance } from '../hex'

export const MAP_COLS = 36
export const MAP_ROWS = 24
export const MAP_NAME = '青岚大陆'
export const REGION_NAME = '东域'

export interface CitySeed {
  id: CityId
  name: string
  level: CityLevel
  hex: HexCoord
  owner: FactionId | null
  population: number
  loyalty: number
  taxRate: number
  buildings: Partial<Record<BuildingKey, number>>
  militia: number
  specialty: string
  flavor: string
  isCapital?: boolean
}

export const CITY_SEEDS: CitySeed[] = [
  {
    id: 'tianshu',
    name: '天枢峰',
    level: 4,
    hex: { c: 6, r: 5 },
    owner: 'qingxuan',
    population: 168000,
    loyalty: 92,
    taxRate: 0.1,
    buildings: { manor: 1, farm: 2, school: 2, spirit: 1, wall: 2, house: 1 },
    militia: 1200,
    specialty: '宗门山门 · 聚灵',
    flavor: '青玄宗立宗之地。七峰环拱，主峰终年云锁，山门石阶九千级，凡人登之需三日。',
    isCapital: true,
  },
  {
    id: 'linjiang',
    name: '临江城',
    level: 3,
    hex: { c: 10, r: 9 },
    owner: 'qingxuan',
    population: 96000,
    loyalty: 72,
    taxRate: 0.1,
    buildings: { manor: 1, farm: 2, market: 1, wall: 2, shield: 1 },
    militia: 900,
    specialty: '江畔 · 水运 +10%',
    flavor: '江畔旧城，控扼东域水陆要冲。城中多本地家族，近来赤霄阁遣人秘密传教，民心略有不稳。',
  },
  {
    id: 'yunmeng',
    name: '云梦泽',
    level: 2,
    hex: { c: 14, r: 7 },
    owner: 'qingxuan',
    population: 28000,
    loyalty: 80,
    taxRate: 0.1,
    buildings: { farm: 1, school: 1 },
    militia: 400,
    specialty: '泽国 · 粮产 +10%',
    flavor: '八百里云梦，水气蒸腾。泽中多灵鱼，渔户依水而居，是青玄宗最重要的粮仓。',
  },
  {
    id: 'luoxia',
    name: '落霞城',
    level: 2,
    hex: { c: 8, r: 14 },
    owner: 'qingxuan',
    population: 24000,
    loyalty: 66,
    taxRate: 0.1,
    buildings: { farm: 1, wall: 1 },
    militia: 300,
    specialty: '边城 · 商路',
    flavor: '西陲小城，城头常年可见赤色晚霞。城中百姓多为散修后裔，性悍，不服管教。',
  },
  {
    id: 'chixiao',
    name: '赤霄关',
    level: 3,
    hex: { c: 18, r: 8 },
    owner: 'chixiao',
    population: 88000,
    loyalty: 84,
    taxRate: 0.1,
    buildings: { manor: 1, farm: 1, wall: 2, school: 1, market: 1 },
    militia: 800,
    specialty: '雄关 · 城防 +0.2',
    flavor: '两山夹峙，一关锁东。赤霄阁在此屯重兵，关墙以火山岩砌成，箭孔终年熏黑。',
  },
  {
    id: 'fentian',
    name: '焚天城',
    level: 3,
    hex: { c: 23, r: 12 },
    owner: 'chixiao',
    population: 112000,
    loyalty: 90,
    taxRate: 0.15,
    buildings: { manor: 1, farm: 2, market: 1, spirit: 1, wall: 1 },
    militia: 900,
    specialty: '火脉 · 灵石 +15%',
    flavor: '城下地火奔涌，昼夜不熄。赤霄阁以火脉炼器，城中十户九炉，空气永远是热的。',
    isCapital: true,
  },
  {
    id: 'luoyan',
    name: '落雁城',
    level: 2,
    hex: { c: 16, r: 13 },
    owner: 'chixiao',
    population: 26000,
    loyalty: 70,
    taxRate: 0.15,
    buildings: { farm: 1, wall: 1 },
    militia: 350,
    specialty: '驿道 · 行军 -1 回合',
    flavor: '北雁南飞至此歇翼。城不大，却是赤霄阁西进的咽喉，驿道上常年跑着押运灵石的马车。',
  },
  {
    id: 'wanshou',
    name: '万兽原',
    level: 3,
    hex: { c: 20, r: 19 },
    owner: 'wanshou',
    population: 76000,
    loyalty: 78,
    taxRate: 0.1,
    buildings: { manor: 1, farm: 1, wall: 1 },
    militia: 700,
    specialty: '兽原 · 驯兽 +20%',
    flavor: '一望无际的荒原，兽吼昼夜不绝。万兽谷以骨为城、以血为盟，人族商队不敢夜行。',
    isCapital: true,
  },
  {
    id: 'cangwu',
    name: '苍梧城',
    level: 2,
    hex: { c: 15, r: 21 },
    owner: 'wanshou',
    population: 22000,
    loyalty: 74,
    taxRate: 0.1,
    buildings: { farm: 1, school: 1 },
    militia: 300,
    specialty: '苍梧 · 药材',
    flavor: '苍梧山北麓的小城，城中多药农。传说山中有千年灵木，万兽谷的妖修视之为祖树。',
  },
  {
    id: 'qingshi',
    name: '青石镇',
    level: 1,
    hex: { c: 12, r: 16 },
    owner: null,
    population: 7000,
    loyalty: 40,
    taxRate: 0.15,
    buildings: { farm: 1 },
    militia: 200,
    specialty: '中立 · 石料',
    flavor: '三省交界的石镇，青石铺街。镇上只有一位老镇长和二百乡勇，谁来了都交税，谁走了都不送。',
  },
  {
    id: 'bailu',
    name: '白鹿镇',
    level: 1,
    hex: { c: 7, r: 20 },
    owner: null,
    population: 6000,
    loyalty: 45,
    taxRate: 0.15,
    buildings: { farm: 1 },
    militia: 180,
    specialty: '中立 · 灵泉',
    flavor: '山坳里的镇子，镇口有白鹿泉，水甘可酿酒。传说饮泉者易开灵根。',
  },
  {
    id: 'xuantie',
    name: '玄铁矿',
    level: 1,
    hex: { c: 5, r: 11 },
    owner: null,
    population: 5000,
    loyalty: 38,
    taxRate: 0.15,
    buildings: { mine: 1, farm: 1 },
    militia: 250,
    specialty: '中立 · 玄铁',
    flavor: '裸露在山表的玄铁矿脉，矿工聚而成镇。矿镇无主，只有一队拿钱办事的护卫。',
  },
]

/** 资源点：等级 1-3，归属由最近的自有城池（2 格内）决定 */
export interface SiteSeed {
  id: string
  hex: HexCoord
  tier: 1 | 2 | 3
  kind: SiteKind
  name: string
}

export const SITE_SEEDS: SiteSeed[] = [
  { id: 's1', hex: { c: 4, r: 3 }, tier: 2, kind: 'vein', name: '寒铁矿脉' },
  { id: 's2', hex: { c: 9, r: 5 }, tier: 1, kind: 'herb', name: '灵芝谷' },
  { id: 's3', hex: { c: 12, r: 11 }, tier: 1, kind: 'vein', name: '碎石矿' },
  { id: 's4', hex: { c: 6, r: 17 }, tier: 2, kind: 'jade', name: '青玉坑' },
  { id: 's5', hex: { c: 16, r: 9 }, tier: 2, kind: 'herb', name: '赤霞草甸' },
  { id: 's6', hex: { c: 21, r: 7 }, tier: 1, kind: 'beast', name: '火鸦巢' },
  { id: 's7', hex: { c: 25, r: 14 }, tier: 3, kind: 'vein', name: '地火灵脉' },
  { id: 's8', hex: { c: 19, r: 15 }, tier: 1, kind: 'beast', name: '狼牙坡' },
  { id: 's9', hex: { c: 23, r: 20 }, tier: 2, kind: 'beast', name: '兽骨原' },
  { id: 's10', hex: { c: 17, r: 22 }, tier: 1, kind: 'herb', name: '苍梧药田' },
  { id: 's11', hex: { c: 28, r: 18 }, tier: 3, kind: 'jade', name: '通天灵玉' },
  { id: 's12', hex: { c: 9, r: 21 }, tier: 1, kind: 'herb', name: '白鹿灵泉' },
  { id: 's13', hex: { c: 14, r: 4 }, tier: 2, kind: 'jade', name: '云梦玉髓' },
  { id: 's14', hex: { c: 2, r: 14 }, tier: 1, kind: 'vein', name: '西陲铜矿' },
]

/** 河流：从北境流入无尽海 */
export const RIVER: HexCoord[] = [
  { c: 4, r: 0 },
  { c: 6, r: 3 },
  { c: 8, r: 6 },
  { c: 10, r: 9 },
  { c: 11, r: 13 },
  { c: 13, r: 17 },
  { c: 15, r: 20 },
  { c: 17, r: 23 },
]

/** 道路：只影响观感，不参与行军计算（v0.1） */
export const ROAD_PAIRS: [CityId, CityId][] = [
  ['tianshu', 'linjiang'],
  ['linjiang', 'luoxia'],
  ['linjiang', 'yunmeng'],
  ['yunmeng', 'chixiao'],
  ['chixiao', 'fentian'],
  ['chixiao', 'luoyan'],
  ['luoxia', 'qingshi'],
  ['fentian', 'wanshou'],
  ['wanshou', 'cangwu'],
  ['bailu', 'luoxia'],
  ['xuantie', 'linjiang'],
]

function noise(c: number, r: number): number {
  return Math.sin(c * 0.19 + r * 0.27) * 0.55 + Math.sin(c * 0.09 - r * 0.15) * 0.45 + Math.sin((c + r) * 0.06) * 0.3
}

function near(c: number, r: number, target: HexCoord, radius: number): boolean {
  return hexDistance({ c, r }, target) <= radius
}

/** 单格地形，纯函数。地形规律全部写在这里，渲染和逻辑共用。 */
export function terrainAt(c: number, r: number): TerrainKey {
  if (c >= 33) return 'abyss'
  if (c === 32) return r < 3 ? 'snow' : 'lake'
  if (r <= 1) return 'snow'
  if (r === 2 && c % 4 === 0) return 'snow'
  if (near(c, r, { c: 24, r: 4 }, 2)) return 'lake'
  if (near(c, r, { c: 13, r: 2 }, 1)) return 'lake'
  if (near(c, r, { c: 6, r: 4 }, 1)) return 'peak'
  if (near(c, r, { c: 27, r: 17 }, 1)) return 'peak'
  if (near(c, r, { c: 11, r: 22 }, 1)) return 'swamp'
  if (near(c, r, { c: 20, r: 19 }, 1)) return 'beastplain'
  const n = noise(c, r)
  if (n > 0.74) return 'peak'
  if (n > 0.44) return 'mountain'
  if (n > 0.12) return 'forest'
  if (n < -0.6) return 'beastplain'
  return 'plain'
}

export function generateTerrain(): TerrainKey[][] {
  const grid: TerrainKey[][] = []
  for (let r = 0; r < MAP_ROWS; r++) {
    const row: TerrainKey[] = []
    for (let c = 0; c < MAP_COLS; c++) row.push(terrainAt(c, r))
    grid.push(row)
  }
  // 城池所在格及其一环必须是可通行陆地，避免城落在湖里
  for (const city of CITY_SEEDS) {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const c = city.hex.c + dc
        const r = city.hex.r + dr
        if (c < 0 || c >= MAP_COLS || r < 0 || r >= MAP_ROWS) continue
        if (grid[r][c] === 'abyss' || grid[r][c] === 'lake') grid[r][c] = 'plain'
      }
    }
    if (grid[city.hex.r][city.hex.c] === 'abyss') grid[city.hex.r][city.hex.c] = 'plain'
  }
  return grid
}

/** 模块级只生成一次，纯静态数据 */
export const TERRAIN_GRID: TerrainKey[][] = generateTerrain()

export function terrainAtHex(h: HexCoord): TerrainKey {
  if (h.r < 0 || h.r >= MAP_ROWS || h.c < 0 || h.c >= MAP_COLS) return 'abyss'
  return TERRAIN_GRID[h.r][h.c]
}
