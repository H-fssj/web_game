/**
 * 青岚大陆 · 八域的地图种子数据。
 *
 * v0.6：120×76 大地图（9120 格），12 域、66 座城、96 个资源点、28 处秘境、12 家势力。
 * 地形是**确定性生成**的（同一份代码永远得到同一张图）：先用噪声铺底，
 * 再叠加山脉、河流、湖泊、荒漠、沼泽、火山、灵脉、古战场，最后做**连通性修复**，
 * 保证任意两座城之间都存在可通行陆路（山峰/湖泊/海渊不可走，河流只能走渡口）。
 *
 * 想换一张图：改 CITY_SEEDS / 特征坐标 / MAP_SEED；想加城：往 CITY_SEEDS 里加一条。
 */
import type { BuildingKey, CityLevel, CityId, FactionId, HexCoord, SiteKind, TerrainKey } from '../types'
import { hexDistance, hexKey, hexLine, hexNeighbors } from '../hex'
import { DUNGEON_SEEDS } from './dungeons'

export const MAP_COLS = 120
export const MAP_ROWS = 76
export const MAP_NAME = '青岚大陆'
export const REGION_NAME = '东域十二州'

export interface RegionDef {
  key: string
  name: string
  /** 区域中心，用最近中心划分（Voronoi） */
  center: HexCoord
  color: string
  desc: string
}

export const REGIONS: RegionDef[] = [
  { key: 'zhongzhou', name: '中州', center: { c: 28, r: 20 }, color: '#6fd3a8', desc: '六域腹地，平原与丘陵相间，宗门林立。' },
  { key: 'dongjing', name: '东境', center: { c: 48, r: 18 }, color: '#b5442e', desc: '地火奔涌，火山与密林交错，赤霄阁据此炼器。' },
  { key: 'beihuang', name: '北荒', center: { c: 30, r: 5 }, color: '#7fa8d8', desc: '终年积雪，通天峰如剑指天，玄天剑宗镇守其间。' },
  { key: 'ximo', name: '西漠', center: { c: 9, r: 17 }, color: '#c9a961', desc: '黄沙千里，绿洲与矿脉藏在沙丘之后。' },
  { key: 'nanjiang', name: '南疆', center: { c: 22, r: 35 }, color: '#c07a5a', desc: '瘴气蒸腾，巨木参天，巫族与万兽谷共处。' },
  { key: 'youhai', name: '幽海', center: { c: 51, r: 33 }, color: '#8a6fb0', desc: '海渊侵蚀的破碎海岸，古战场与幽冥教共生。' },
  { key: 'donghai', name: '东海', center: { c: 64, r: 20 }, color: '#4f9fb8', desc: '新拓的东海诸岛与海崖，太虚道宫与天机阁在此争渡。' },
  { key: 'nanhuang', name: '南荒', center: { c: 36, r: 42 }, color: '#b0603f', desc: '瘴雨蛮烟的最南端，血河宗与金乌商队沿赤水往来。' },
  // v0.6：更东、更南的四域
  { key: 'beiming', name: '北溟', center: { c: 88, r: 5 }, color: '#5f7fa8', desc: '极北冰海与浮岛，雪线以下的矿脉养活了玄天剑宗最远的边军。' },
  { key: 'dongming', name: '东溟', center: { c: 100, r: 22 }, color: '#3f8fa8', desc: '东海之外的群岛与暗礁，太虚道宫、天机阁与散修盟在此争渡。' },
  { key: 'yunzhou', name: '云州', center: { c: 96, r: 48 }, color: '#8a9fd0', desc: '云海翻涌的高原，古战场与旧仙台散落其间，是四战之地。' },
  { key: 'nanming', name: '南溟', center: { c: 44, r: 66 }, color: '#4f8a8a', desc: '瘴海与火山交错的天涯，蛊兽、血修与沉船宝藏一同埋在黑水里。' },
]

export function regionAtHex(hex: HexCoord): RegionDef {
  let best = REGIONS[0]
  let bestDistance = Number.POSITIVE_INFINITY
  for (const region of REGIONS) {
    const distance = hexDistance(hex, region.center)
    if (distance < bestDistance) {
      bestDistance = distance
      best = region
    }
  }
  return best
}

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
  region: string
}

export const CITY_SEEDS: CitySeed[] = [
  // ---------------- 青玄宗 ----------------
  {
    id: 'tianshu',
    name: '天枢峰',
    level: 4,
    hex: { c: 26, r: 18 },
    owner: 'qingxuan',
    population: 186000,
    loyalty: 92,
    taxRate: 0.1,
    buildings: { manor: 2, farm: 2, school: 2, spirit: 1, wall: 2, house: 1, granary: 1 },
    militia: 1400,
    specialty: '宗门山门 · 聚灵',
    flavor: '青玄宗立宗之地。七峰环拱，主峰终年云锁，山门石阶九千级，凡人登之需三日。',
    isCapital: true,
    region: '中州',
  },
  {
    id: 'linjiang',
    name: '临江城',
    level: 3,
    hex: { c: 32, r: 22 },
    owner: 'qingxuan',
    population: 98000,
    loyalty: 74,
    taxRate: 0.1,
    buildings: { manor: 1, farm: 2, market: 1, wall: 2, shield: 1, forge: 1 },
    militia: 1000,
    specialty: '江畔 · 水运 +10%',
    flavor: '江畔旧城，控扼东域水陆要冲。城中多本地家族，近来赤霄阁遣人秘密传教，民心略有不稳。',
    region: '中州',
  },
  {
    id: 'yunmeng',
    name: '云梦泽',
    level: 2,
    hex: { c: 22, r: 24 },
    owner: 'qingxuan',
    population: 32000,
    loyalty: 80,
    taxRate: 0.1,
    buildings: { farm: 1, school: 1, alchemy: 1 },
    militia: 450,
    specialty: '泽国 · 粮产 +10%',
    flavor: '八百里云梦，水气蒸腾。泽中多灵鱼，渔户依水而居，是青玄宗最重要的粮仓。',
    region: '中州',
  },
  {
    id: 'luoxia',
    name: '落霞城',
    level: 2,
    hex: { c: 18, r: 16 },
    owner: 'qingxuan',
    population: 27000,
    loyalty: 66,
    taxRate: 0.1,
    buildings: { farm: 1, wall: 1, market: 1 },
    militia: 350,
    specialty: '边城 · 商路',
    flavor: '西陲小城，城头常年可见赤色晚霞。城中百姓多为散修后裔，性悍，不服管教。',
    region: '中州',
  },

  // ---------------- 赤霄阁 ----------------
  {
    id: 'chixiao',
    name: '赤霄关',
    level: 3,
    hex: { c: 42, r: 18 },
    owner: 'chixiao',
    population: 92000,
    loyalty: 84,
    taxRate: 0.1,
    buildings: { manor: 1, farm: 1, wall: 2, school: 1, market: 1, forge: 1 },
    militia: 900,
    specialty: '雄关 · 城防 +0.2',
    flavor: '两山夹峙，一关锁东。赤霄阁在此屯重兵，关墙以火山岩砌成，箭孔终年熏黑。',
    region: '东境',
  },
  {
    id: 'fentian',
    name: '焚天城',
    level: 4,
    hex: { c: 48, r: 14 },
    owner: 'chixiao',
    population: 168000,
    loyalty: 90,
    taxRate: 0.15,
    buildings: { manor: 2, farm: 2, market: 1, spirit: 1, wall: 2, forge: 2 },
    militia: 1100,
    specialty: '火脉 · 灵石 +15%',
    flavor: '城下地火奔涌，昼夜不熄。赤霄阁以火脉炼器，城中十户九炉，空气永远是热的。',
    isCapital: true,
    region: '东境',
  },
  {
    id: 'luoyan',
    name: '落雁城',
    level: 2,
    hex: { c: 45, r: 24 },
    owner: 'chixiao',
    population: 31000,
    loyalty: 70,
    taxRate: 0.15,
    buildings: { farm: 1, wall: 1, market: 1 },
    militia: 380,
    specialty: '驿道 · 行军 -1 回合',
    flavor: '北雁南飞至此歇翼。城不大，却是赤霄阁西进的咽喉，驿道上常年跑着押运灵石的马车。',
    region: '东境',
  },

  // ---------------- 万兽谷 ----------------
  {
    id: 'wanshou',
    name: '万兽原',
    level: 4,
    hex: { c: 34, r: 32 },
    owner: 'wanshou',
    population: 148000,
    loyalty: 78,
    taxRate: 0.1,
    buildings: { manor: 2, farm: 1, wall: 2, school: 1 },
    militia: 950,
    specialty: '兽原 · 驯兽 +20%',
    flavor: '一望无际的荒原，兽吼昼夜不绝。万兽谷以骨为城、以血为盟，人族商队不敢夜行。',
    isCapital: true,
    region: '南疆',
  },
  {
    id: 'cangwu',
    name: '苍梧城',
    level: 2,
    hex: { c: 26, r: 34 },
    owner: 'wanshou',
    population: 29000,
    loyalty: 74,
    taxRate: 0.1,
    buildings: { farm: 1, school: 1, alchemy: 1 },
    militia: 320,
    specialty: '苍梧 · 药材',
    flavor: '苍梧山北麓的小城，城中多药农。传说山中有千年灵木，万兽谷的妖修视之为祖树。',
    region: '南疆',
  },
  {
    id: 'shouya',
    name: '兽牙寨',
    level: 2,
    hex: { c: 40, r: 36 },
    owner: 'wanshou',
    population: 24000,
    loyalty: 76,
    taxRate: 0.1,
    buildings: { farm: 1, wall: 1 },
    militia: 300,
    specialty: '兽寨 · 兵源',
    flavor: '寨墙以巨兽獠牙为桩，寨中人人能战。万兽谷的先锋多出自此处。',
    region: '南疆',
  },

  // ---------------- 玄天剑宗 ----------------
  {
    id: 'xuantian',
    name: '玄天峰',
    level: 4,
    hex: { c: 30, r: 6 },
    owner: 'xuantian',
    population: 162000,
    loyalty: 88,
    taxRate: 0.1,
    buildings: { manor: 2, farm: 1, school: 2, spirit: 2, wall: 2 },
    militia: 1200,
    specialty: '剑峰 · 修炼 +20%',
    flavor: '北荒第一峰，峰顶终年积雪。玄天剑宗以剑立宗，弟子人人腰悬一柄无鞘之剑。',
    isCapital: true,
    region: '北荒',
  },
  {
    id: 'jianmen',
    name: '剑门关',
    level: 3,
    hex: { c: 24, r: 9 },
    owner: 'xuantian',
    population: 86000,
    loyalty: 82,
    taxRate: 0.1,
    buildings: { manor: 1, wall: 2, school: 1, farm: 1 },
    militia: 850,
    specialty: '剑门 · 城防 +0.2',
    flavor: '两峰如剑，一关锁北。玄天剑宗在此挡住北荒兽潮三百年。',
    region: '北荒',
  },
  {
    id: 'baihong',
    name: '白虹城',
    level: 2,
    hex: { c: 37, r: 9 },
    owner: 'xuantian',
    population: 31000,
    loyalty: 80,
    taxRate: 0.1,
    buildings: { farm: 1, market: 1 },
    militia: 360,
    specialty: '白虹 · 商路',
    flavor: '雪山下的白虹城，因一道终年不散的雪虹得名。城中多剑铺，凡铁也能卖出灵剑的价。',
    region: '北荒',
  },

  // ---------------- 药王谷 ----------------
  {
    id: 'yaowang',
    name: '药王谷',
    level: 3,
    hex: { c: 10, r: 14 },
    owner: 'yaowang',
    population: 72000,
    loyalty: 86,
    taxRate: 0.1,
    buildings: { manor: 1, farm: 2, alchemy: 2, market: 1, school: 1 },
    militia: 600,
    specialty: '药谷 · 丹产 +20%',
    flavor: '西漠边缘的一片绿洲，谷中种满灵草。药王谷不争天下，只做天下人的生意。',
    isCapital: true,
    region: '西漠',
  },
  {
    id: 'baicao',
    name: '百草集',
    level: 2,
    hex: { c: 14, r: 20 },
    owner: 'yaowang',
    population: 27000,
    loyalty: 82,
    taxRate: 0.1,
    buildings: { farm: 1, alchemy: 1, market: 1 },
    militia: 280,
    specialty: '药集 · 材料',
    flavor: '每逢初五，西漠的药农都会来此赶集。百草集没有城墙，只有一条长街和满街药香。',
    region: '西漠',
  },

  // ---------------- 幽冥教 ----------------
  {
    id: 'youming',
    name: '幽冥殿',
    level: 4,
    hex: { c: 50, r: 34 },
    owner: 'youming',
    population: 138000,
    loyalty: 72,
    taxRate: 0.15,
    buildings: { manor: 2, wall: 2, spirit: 1, school: 1, alchemy: 1 },
    militia: 1000,
    specialty: '幽冥 · 修炼 +25%',
    flavor: '海崖下的黑石大殿，终年不见天日。幽冥教以魂火为灯，教众自称「渡人」。',
    isCapital: true,
    region: '幽海',
  },
  {
    id: 'baiguling',
    name: '白骨岭',
    level: 2,
    hex: { c: 44, r: 29 },
    owner: 'youming',
    population: 26000,
    loyalty: 68,
    taxRate: 0.15,
    buildings: { wall: 1, farm: 1 },
    militia: 320,
    specialty: '白骨 · 古战场',
    flavor: '岭上寸草不生，遍地白骨。传说每一具白骨都是一场大战留下的。',
    region: '幽海',
  },
  {
    id: 'wangchuan',
    name: '忘川渡',
    level: 2,
    hex: { c: 54, r: 30 },
    owner: 'youming',
    population: 23000,
    loyalty: 70,
    taxRate: 0.15,
    buildings: { farm: 1, market: 1 },
    militia: 300,
    specialty: '忘川 · 渡口',
    flavor: '海渊边唯一的渡口，渡船不载活人。忘川渡的船夫只收灵石，不问来路。',
    region: '幽海',
  },

  // ---------------- 散修盟 ----------------
  {
    id: 'ziyou',
    name: '自由坊',
    level: 3,
    hex: { c: 16, r: 26 },
    owner: 'sanxiu',
    population: 70000,
    loyalty: 64,
    taxRate: 0.1,
    buildings: { manor: 1, market: 2, farm: 1, school: 1 },
    militia: 650,
    specialty: '自由坊 · 交易',
    flavor: '散修们凑出来的城，没有城主，只有议事堂。什么都能买，什么都能卖，包括消息。',
    isCapital: true,
    region: '西漠',
  },
  {
    id: 'luoyun',
    name: '落云驿',
    level: 2,
    hex: { c: 20, r: 12 },
    owner: 'sanxiu',
    population: 25000,
    loyalty: 66,
    taxRate: 0.1,
    buildings: { farm: 1, market: 1 },
    militia: 260,
    specialty: '驿镇 · 中转',
    flavor: '北荒商道上的驿站，南来北往的散修在此歇脚，也在此交换彼此不敢声张的消息。',
    region: '北荒',
  },

  // ---------------- 南疆巫族 ----------------
  {
    id: 'wushen',
    name: '巫神寨',
    level: 3,
    hex: { c: 10, r: 33 },
    owner: 'nanjiang',
    population: 64000,
    loyalty: 76,
    taxRate: 0.1,
    buildings: { manor: 1, farm: 1, wall: 1, school: 1 },
    militia: 700,
    specialty: '巫寨 · 蛊术',
    flavor: '寨中高耸的图腾柱上缠满蛊虫。巫族不信仙，只信祖灵与蛊。',
    isCapital: true,
    region: '南疆',
  },
  {
    id: 'guxi',
    name: '蛊溪',
    level: 2,
    hex: { c: 6, r: 28 },
    owner: 'nanjiang',
    population: 22000,
    loyalty: 74,
    taxRate: 0.1,
    buildings: { farm: 1, alchemy: 1 },
    militia: 280,
    specialty: '蛊溪 · 毒材',
    flavor: '溪水呈幽绿色，溪边人家以养蛊为业。蛊溪的毒材，丹师又怕又爱。',
    region: '南疆',
  },

  // ---------------- 中立 ----------------
  {
    id: 'qingshi',
    name: '青石镇',
    level: 2,
    hex: { c: 24, r: 28 },
    owner: null,
    population: 12000,
    loyalty: 40,
    taxRate: 0.15,
    buildings: { farm: 1, market: 1, wall: 1 },
    militia: 300,
    specialty: '中立 · 石料',
    flavor: '三省交界的石镇，青石铺街。镇上只有一位老镇长和二百乡勇，谁来了都交税，谁走了都不送。',
    region: '中州',
  },
  {
    id: 'bailu',
    name: '白鹿镇',
    level: 2,
    hex: { c: 14, r: 8 },
    owner: null,
    population: 9000,
    loyalty: 45,
    taxRate: 0.15,
    buildings: { farm: 1, school: 1 },
    militia: 250,
    specialty: '中立 · 灵泉',
    flavor: '山坳里的镇子，镇口有白鹿泉，水甘可酿酒。传说饮泉者易开灵根。',
    region: '北荒',
  },
  {
    id: 'xuantie',
    name: '玄铁矿',
    level: 2,
    hex: { c: 6, r: 20 },
    owner: null,
    population: 10000,
    loyalty: 38,
    taxRate: 0.15,
    buildings: { mine: 2, farm: 1, wall: 1 },
    militia: 350,
    specialty: '中立 · 玄铁',
    flavor: '裸露在山表的玄铁矿脉，矿工聚而成镇。矿镇无主，只有一队拿钱办事的护卫。',
    region: '西漠',
  },

  // ---------------- 太虚道宫（v0.5） ----------------
  {
    id: 'taiqing',
    name: '太清宫',
    level: 4,
    hex: { c: 64, r: 8 },
    owner: 'taixu',
    population: 154000,
    loyalty: 86,
    taxRate: 0.1,
    buildings: { manor: 2, farm: 1, school: 2, spirit: 2, shield: 1, wall: 2 },
    militia: 1150,
    specialty: '海崖道宫 · 修炼 +20%',
    flavor: '东海崖顶的白色道宫，潮声终日不歇。太虚道宫讲「清静无为」，却把整条东海航路握在手里。',
    isCapital: true,
    region: '东海',
  },
  {
    id: 'zixiao',
    name: '紫霄城',
    level: 3,
    hex: { c: 60, r: 13 },
    owner: 'taixu',
    population: 76000,
    loyalty: 80,
    taxRate: 0.1,
    buildings: { manor: 1, market: 1, school: 1, wall: 1, farm: 1 },
    militia: 700,
    specialty: '紫气 · 灵石 +10%',
    flavor: '紫霄城依海而建，城中多占星台。太虚弟子说，东海每一场风暴都能在这里提前三日看到。',
    region: '东海',
  },

  // ---------------- 天机阁（v0.5） ----------------
  {
    id: 'xingshu',
    name: '星枢城',
    level: 3,
    hex: { c: 66, r: 24 },
    owner: 'tianji',
    population: 82000,
    loyalty: 74,
    taxRate: 0.15,
    buildings: { manor: 1, market: 2, school: 1, wall: 1, spirit: 1 },
    militia: 760,
    specialty: '星枢 · 情报 +',
    flavor: '城中心是一座昼夜旋转的铜制星盘。天机阁卖消息，也卖「没有发生的事」。',
    isCapital: true,
    region: '东海',
  },
  {
    id: 'guanlan',
    name: '观澜驿',
    level: 2,
    hex: { c: 60, r: 30 },
    owner: 'tianji',
    population: 28000,
    loyalty: 70,
    taxRate: 0.15,
    buildings: { market: 1, farm: 1, wall: 1 },
    militia: 340,
    specialty: '观澜 · 商路',
    flavor: '海崖上的小驿，专供天机阁的信鸽与商队歇脚。驿墙刻满看不懂的星图。',
    region: '东海',
  },

  // ---------------- 血河宗（v0.5） ----------------
  {
    id: 'chishui',
    name: '赤水城',
    level: 4,
    hex: { c: 38, r: 42 },
    owner: 'xuehe',
    population: 132000,
    loyalty: 66,
    taxRate: 0.15,
    buildings: { manor: 2, wall: 2, school: 1, alchemy: 1, forge: 1 },
    militia: 1050,
    specialty: '血河 · 战力 +20%',
    flavor: '城下赤水终年浑浊，传说河底沉着血河宗历代宗主的尸骨。城中人不怕死，只怕死得不够值。',
    isCapital: true,
    region: '南荒',
  },
  {
    id: 'xuehe',
    name: '血河渡',
    level: 2,
    hex: { c: 44, r: 42 },
    owner: 'xuehe',
    population: 24000,
    loyalty: 62,
    taxRate: 0.15,
    buildings: { farm: 1, wall: 1, alchemy: 1 },
    militia: 380,
    specialty: '血渡 · 兵源',
    flavor: '赤水最窄处的渡口，木桩上系满红布。血河宗的新弟子都要在这里过一夜。',
    region: '南荒',
  },

  // ---------------- 金乌商盟（v0.5） ----------------
  {
    id: 'jinwu',
    name: '金乌港',
    level: 3,
    hex: { c: 58, r: 39 },
    owner: 'jinwu',
    population: 88000,
    loyalty: 72,
    taxRate: 0.1,
    buildings: { manor: 1, market: 2, farm: 1, wall: 1, warehouse: 1 },
    militia: 700,
    specialty: '金乌 · 贸易 +15%',
    flavor: '六域最南的深水港，金乌商盟的船队从这里驶向无尽海渊。港口的税吏比水手还多。',
    isCapital: true,
    region: '幽海',
  },
  {
    id: 'haishi',
    name: '海市',
    level: 2,
    hex: { c: 65, r: 35 },
    owner: 'jinwu',
    population: 30000,
    loyalty: 68,
    taxRate: 0.1,
    buildings: { market: 1, farm: 1, wall: 1 },
    militia: 320,
    specialty: '海市 · 交易',
    flavor: '只在退潮时出现的海上集市，船舷连着船舷。金乌商盟在这里买卖一切，包括别人的秘密。',
    region: '东海',
  },

  // ---------------- 中立（v0.5） ----------------
  {
    id: 'wanghaizhen',
    name: '望海镇',
    level: 2,
    hex: { c: 68, r: 18 },
    owner: null,
    population: 11000,
    loyalty: 42,
    taxRate: 0.15,
    buildings: { farm: 1, market: 1, wall: 1 },
    militia: 260,
    specialty: '中立 · 海路',
    flavor: '东海尽头的小镇，镇民以打捞沉船为生。他们不问船从哪里来，只问船上还有没有活人。',
    region: '东海',
  },
  {
    id: 'nanhuangji',
    name: '南荒集',
    level: 2,
    hex: { c: 28, r: 43 },
    owner: null,
    population: 9000,
    loyalty: 40,
    taxRate: 0.15,
    buildings: { farm: 1, market: 1 },
    militia: 220,
    specialty: '中立 · 药材',
    flavor: '南荒边缘的露天集市，瘴气最淡的三天开市。药农、蛊师与逃犯在同一张桌上喝酒。',
    region: '南荒',
  },
  {
    id: 'duanrenya',
    name: '断刃崖',
    level: 2,
    hex: { c: 54, r: 5 },
    owner: null,
    population: 8000,
    loyalty: 38,
    taxRate: 0.15,
    buildings: { mine: 1, wall: 1 },
    militia: 280,
    specialty: '中立 · 矿材',
    flavor: '北荒与东海交界的断崖，崖壁插满断剑。矿工说，每一柄断剑下面都埋着一个不肯走的人。',
    region: '北荒',
  },
  {
    id: 'huangsha',
    name: '黄沙隘',
    level: 2,
    hex: { c: 3, r: 40 },
    owner: null,
    population: 7000,
    loyalty: 36,
    taxRate: 0.15,
    buildings: { farm: 1, wall: 1 },
    militia: 200,
    specialty: '中立 · 关隘',
    flavor: '西漠通往南荒的唯一隘口，风沙一年只停两个月。守隘的老兵说，隘口外面不是路，是命。',
    region: '西漠',
  },

  // ---------------- v0.6 新拓：北溟 / 东溟 / 云州 / 南溟 ----------------
  {
    id: 'qingxi',
    name: '青溪镇',
    level: 2,
    hex: { c: 36, r: 25 },
    owner: 'qingxuan',
    population: 26000,
    loyalty: 78,
    taxRate: 0.1,
    buildings: { farm: 1, market: 1, school: 1, wall: 1 },
    militia: 320,
    specialty: '溪谷 · 灵田',
    flavor: '天枢峰东南的溪谷小镇，溪水终年带着一丝灵气温润。青玄宗新收的弟子多在此习字。',
    region: '中州',
  },
  {
    id: 'cuizhu',
    name: '翠竹峰',
    level: 3,
    hex: { c: 20, r: 21 },
    owner: 'qingxuan',
    population: 61000,
    loyalty: 82,
    taxRate: 0.1,
    buildings: { manor: 1, farm: 2, school: 1, spirit: 1 },
    militia: 520,
    specialty: '竹峰 · 修炼 +10%',
    flavor: '满山翠竹，风过如海。青玄宗女弟子多居此峰，竹下埋着历代剑侍的旧剑。',
    region: '中州',
  },
  {
    id: 'zhurong',
    name: '祝融城',
    level: 3,
    hex: { c: 74, r: 26 },
    owner: 'chixiao',
    population: 68000,
    loyalty: 76,
    taxRate: 0.15,
    buildings: { manor: 1, forge: 1, wall: 2, farm: 1 },
    militia: 620,
    specialty: '火城 · 炼器',
    flavor: '赤霄阁东拓后的第一座大城，城下引地火，城上终年飘着炉烟。',
    region: '东溟',
  },
  {
    id: 'chiyan',
    name: '赤焰堡',
    level: 2,
    hex: { c: 52, r: 17 },
    owner: 'chixiao',
    population: 24000,
    loyalty: 72,
    taxRate: 0.15,
    buildings: { farm: 1, wall: 1, forge: 1 },
    militia: 280,
    specialty: '火堡 · 兵器',
    flavor: '焚天城北面的小堡，专为赤霄阁打造制式灵刀。堡里的孩子先学握锤，再学握笔。',
    region: '东境',
  },
  {
    id: 'shoulie',
    name: '兽猎原',
    level: 2,
    hex: { c: 62, r: 54 },
    owner: 'wanshou',
    population: 21000,
    loyalty: 70,
    taxRate: 0.1,
    buildings: { farm: 1, wall: 1, market: 1 },
    militia: 300,
    specialty: '猎原 · 兽材',
    flavor: '南溟边缘的猎场，万兽谷的年轻妖修在此猎取第一头属于自己的兽。',
    region: '云州',
  },
  {
    id: 'langya',
    name: '狼牙寨',
    level: 3,
    hex: { c: 30, r: 52 },
    owner: 'wanshou',
    population: 42000,
    loyalty: 74,
    taxRate: 0.1,
    buildings: { manor: 1, farm: 1, wall: 2, school: 1 },
    militia: 480,
    specialty: '狼寨 · 兵源',
    flavor: '寨墙用整排狼牙嵌成，寨中孩童十岁便要独自入山。万兽谷的狼骑多出于此。',
    region: '南疆',
  },
  {
    id: 'beiling',
    name: '北岭关',
    level: 3,
    hex: { c: 84, r: 10 },
    owner: 'xuantian',
    population: 54000,
    loyalty: 84,
    taxRate: 0.1,
    buildings: { manor: 1, wall: 2, school: 1, farm: 1, mine: 1 },
    militia: 580,
    specialty: '北岭 · 城防 +0.2',
    flavor: '玄天剑宗北拓后修的关城，关外就是北溟冰海。守关弟子每三年一轮换。',
    region: '北溟',
  },
  {
    id: 'hanjiang',
    name: '寒江渡',
    level: 2,
    hex: { c: 72, r: 6 },
    owner: 'xuantian',
    population: 23000,
    loyalty: 80,
    taxRate: 0.1,
    buildings: { farm: 1, wall: 1, warehouse: 1 },
    militia: 260,
    specialty: '寒渡 · 中转',
    flavor: '寒江入海口的小渡，冬季封冻，商队便从冰面上过。渡口旗杆上挂着剑宗的白布。',
    region: '北溟',
  },
  {
    id: 'danxia',
    name: '丹霞谷',
    level: 3,
    hex: { c: 82, r: 42 },
    owner: 'yaowang',
    population: 58000,
    loyalty: 82,
    taxRate: 0.1,
    buildings: { manor: 1, farm: 2, alchemy: 2, market: 1 },
    militia: 480,
    specialty: '丹霞 · 丹产 +20%',
    flavor: '药王谷东出的分谷，谷中红岩如霞，灵草长在岩缝里，比西漠的更烈。',
    region: '云州',
  },
  {
    id: 'qingnang',
    name: '青囊镇',
    level: 2,
    hex: { c: 16, r: 34 },
    owner: 'yaowang',
    population: 20000,
    loyalty: 78,
    taxRate: 0.1,
    buildings: { farm: 1, alchemy: 1, market: 1 },
    militia: 220,
    specialty: '青囊 · 药集',
    flavor: '药王谷南面的药农小镇，家家门前晾着药。镇名取自「青囊济世」四个字。',
    region: '西漠',
  },
  {
    id: 'youyuan',
    name: '幽渊城',
    level: 3,
    hex: { c: 104, r: 36 },
    owner: 'youming',
    population: 63000,
    loyalty: 66,
    taxRate: 0.15,
    buildings: { manor: 1, wall: 2, spirit: 1, alchemy: 1 },
    militia: 560,
    specialty: '幽渊 · 魂火',
    flavor: '东溟海沟边的黑石城，城外是断崖，城内终年点着魂火。幽冥教在此接引「有缘人」。',
    region: '云州',
  },
  {
    id: 'guimen',
    name: '鬼门关',
    level: 2,
    hex: { c: 90, r: 52 },
    owner: 'youming',
    population: 25000,
    loyalty: 64,
    taxRate: 0.15,
    buildings: { wall: 2, farm: 1, altar: 1 },
    militia: 300,
    specialty: '鬼门 · 关隘',
    flavor: '云州与南溟之间的唯一隘口，关门以白骨砌成。过关的人要在门洞里点一盏灯。',
    region: '云州',
  },
  {
    id: 'baiye',
    name: '百业城',
    level: 3,
    hex: { c: 105, r: 16 },
    owner: 'sanxiu',
    population: 72000,
    loyalty: 68,
    taxRate: 0.1,
    buildings: { manor: 1, market: 2, farm: 1, warehouse: 1 },
    militia: 500,
    specialty: '百业 · 交易 +15%',
    flavor: '散修盟在东溟最大的落脚点，城中三百六十行俱全。这里的规矩只有一条：买卖自由。',
    region: '东溟',
  },
  {
    id: 'dukou',
    name: '渡口集',
    level: 2,
    hex: { c: 70, r: 32 },
    owner: 'sanxiu',
    population: 19000,
    loyalty: 66,
    taxRate: 0.1,
    buildings: { market: 1, farm: 1, wall: 1 },
    militia: 200,
    specialty: '渡集 · 中转',
    flavor: '幽海与东海之间的渡口集市，涨潮时船挨着船，退潮时只剩一片烂泥和几条野狗。',
    region: '幽海',
  },
  {
    id: 'zuyin',
    name: '祖灵谷',
    level: 3,
    hex: { c: 18, r: 58 },
    owner: 'nanjiang',
    population: 48000,
    loyalty: 74,
    taxRate: 0.1,
    buildings: { manor: 1, farm: 1, wall: 2, school: 1 },
    militia: 520,
    specialty: '祖灵 · 蛊术',
    flavor: '南溟密林深处的巫族祖地，谷中图腾柱比树还高。每年秋分，全族在此祭祖。',
    region: '南溟',
  },
  {
    id: 'wugu',
    name: '万蛊林',
    level: 2,
    hex: { c: 8, r: 50 },
    owner: 'nanjiang',
    population: 17000,
    loyalty: 72,
    taxRate: 0.1,
    buildings: { farm: 1, alchemy: 1, wall: 1 },
    militia: 240,
    specialty: '蛊林 · 毒材',
    flavor: '林间雾气终年不散，蛊虫在落叶下爬行。巫族的孩子在这里认第一种蛊。',
    region: '南溟',
  },
  {
    id: 'chaosheng',
    name: '潮生岛',
    level: 3,
    hex: { c: 112, r: 22 },
    owner: 'taixu',
    population: 60000,
    loyalty: 82,
    taxRate: 0.1,
    buildings: { manor: 1, farm: 1, school: 2, spirit: 1, wall: 1 },
    militia: 500,
    specialty: '潮生 · 修炼 +15%',
    flavor: '东溟深处的环形岛，潮声与诵经声混在一起。太虚道宫在此观测潮汐与天机。',
    region: '东溟',
  },
  {
    id: 'yunjing',
    name: '云境',
    level: 2,
    hex: { c: 106, r: 42 },
    owner: 'taixu',
    population: 22000,
    loyalty: 78,
    taxRate: 0.1,
    buildings: { farm: 1, school: 1, wall: 1 },
    militia: 220,
    specialty: '云境 · 悟道',
    flavor: '建在云海之上的小道观，一年有半年在云里。太虚弟子说，这里离天最近。',
    region: '云州',
  },
  {
    id: 'yanji',
    name: '演机楼',
    level: 2,
    hex: { c: 88, r: 30 },
    owner: 'tianji',
    population: 26000,
    loyalty: 72,
    taxRate: 0.15,
    buildings: { market: 1, school: 1, wall: 1, spirit: 1 },
    militia: 240,
    specialty: '演机 · 情报',
    flavor: '天机阁东溟分楼，楼中摆着七十二架算盘。阁员说，算的不是账，是命。',
    region: '东溟',
  },
  {
    id: 'xingye',
    name: '星野驿',
    level: 3,
    hex: { c: 112, r: 48 },
    owner: 'tianji',
    population: 50000,
    loyalty: 70,
    taxRate: 0.15,
    buildings: { manor: 1, market: 1, school: 1, wall: 1 },
    militia: 420,
    specialty: '星野 · 商路',
    flavor: '云州东缘的驿站，夜里能看见整条银河。天机阁的信鸽从这里飞往四海。',
    region: '云州',
  },
  {
    id: 'xuepu',
    name: '血瀑城',
    level: 3,
    hex: { c: 58, r: 60 },
    owner: 'xuehe',
    population: 59000,
    loyalty: 62,
    taxRate: 0.15,
    buildings: { manor: 1, wall: 2, forge: 1, farm: 1 },
    militia: 600,
    specialty: '血瀑 · 战力 +15%',
    flavor: '赤水南源的一道血色瀑布，血河宗在瀑布下筑城。城中人相信，死在瀑下的人会变成水。',
    region: '南溟',
  },
  {
    id: 'hongya',
    name: '红崖寨',
    level: 2,
    hex: { c: 74, r: 58 },
    owner: 'xuehe',
    population: 21000,
    loyalty: 60,
    taxRate: 0.15,
    buildings: { wall: 1, farm: 1, alchemy: 1 },
    militia: 280,
    specialty: '红崖 · 兵源',
    flavor: '南溟红崖上的血河宗哨寨，崖壁被血染成暗红。寨中不留俘虏。',
    region: '南溟',
  },
  {
    id: 'jinzhou',
    name: '金舟港',
    level: 3,
    hex: { c: 108, r: 60 },
    owner: 'jinwu',
    population: 66000,
    loyalty: 70,
    taxRate: 0.1,
    buildings: { manor: 1, market: 2, warehouse: 1, wall: 1 },
    militia: 460,
    specialty: '金舟 · 贸易 +20%',
    flavor: '云州南岸的深水良港，金乌商盟的远洋船队从这里出发。港口的灯塔日夜不熄。',
    region: '云州',
  },
  {
    id: 'yanhuo',
    name: '盐火集',
    level: 2,
    hex: { c: 94, r: 60 },
    owner: 'jinwu',
    population: 18000,
    loyalty: 68,
    taxRate: 0.1,
    buildings: { market: 1, farm: 1, wall: 1 },
    militia: 190,
    specialty: '盐火 · 盐铁',
    flavor: '海边晒盐、岸上烧窑的小集市。盐火集的盐比灵石好使，南溟的船工只认这里的盐。',
    region: '南溟',
  },
  {
    id: 'yunmen',
    name: '云门关',
    level: 2,
    hex: { c: 86, r: 22 },
    owner: null,
    population: 12000,
    loyalty: 42,
    taxRate: 0.15,
    buildings: { wall: 2, farm: 1, market: 1 },
    militia: 300,
    specialty: '中立 · 关隘',
    flavor: '东溟群岛与东海之间的关门，谁占了这里，谁就能收整条航路的过路费。',
    region: '东溟',
  },
  {
    id: 'canglang',
    name: '沧浪屿',
    level: 2,
    hex: { c: 116, r: 30 },
    owner: null,
    population: 9000,
    loyalty: 40,
    taxRate: 0.15,
    buildings: { farm: 1, market: 1, wall: 1 },
    militia: 200,
    specialty: '中立 · 渔港',
    flavor: '东溟最东的小岛，岛上只有渔户和一座废弃的灯塔。据说灯塔下面有条沉船。',
    region: '东溟',
  },
  {
    id: 'gumu',
    name: '古木原',
    level: 2,
    hex: { c: 50, r: 66 },
    owner: null,
    population: 10000,
    loyalty: 38,
    taxRate: 0.15,
    buildings: { farm: 1, wall: 1 },
    militia: 240,
    specialty: '中立 · 巨木',
    flavor: '南溟腹地的巨木原，树高百丈，树冠遮天。原上的人住在树洞里，从不落地面。',
    region: '南溟',
  },
  {
    id: 'heifeng',
    name: '黑风口',
    level: 2,
    hex: { c: 76, r: 44 },
    owner: null,
    population: 8000,
    loyalty: 36,
    taxRate: 0.15,
    buildings: { wall: 1, mine: 1 },
    militia: 220,
    specialty: '中立 · 矿关',
    flavor: '云州黑风口的矿镇，风大得能把人吹下悬崖。矿工腰间都系着铁链。',
    region: '云州',
  },
  {
    id: 'luohun',
    name: '落魂渡',
    level: 2,
    hex: { c: 100, r: 66 },
    owner: null,
    population: 8000,
    loyalty: 34,
    taxRate: 0.15,
    buildings: { farm: 1, wall: 1 },
    militia: 200,
    specialty: '中立 · 渡口',
    flavor: '南溟与云州之间的渡口，传说渡船会在雾里多载一个人。船夫从不数人数。',
    region: '南溟',
  },
]

/** 资源点：按类别产出具名材料，等级 1–5 */
export interface SiteSeed {
  id: string
  hex: HexCoord
  tier: 1 | 2 | 3 | 4 | 5
  kind: SiteKind
  name: string
}

export const SITE_SEEDS: SiteSeed[] = [
  // 灵草
  { id: 's1', hex: { c: 19, r: 22 }, tier: 1, kind: 'herb', name: '灵芝谷' },
  { id: 's2', hex: { c: 12, r: 12 }, tier: 2, kind: 'herb', name: '赤霞草甸' },
  { id: 's3', hex: { c: 27, r: 15 }, tier: 3, kind: 'herb', name: '九叶密林' },
  { id: 's4', hex: { c: 35, r: 12 }, tier: 2, kind: 'herb', name: '白虹药圃' },
  { id: 's5', hex: { c: 31, r: 28 }, tier: 2, kind: 'herb', name: '苍梧药田' },
  { id: 's6', hex: { c: 43, r: 32 }, tier: 3, kind: 'herb', name: '幽兰谷' },
  { id: 's7', hex: { c: 16, r: 6 }, tier: 3, kind: 'herb', name: '雪莲崖' },
  { id: 's8', hex: { c: 52, r: 22 }, tier: 4, kind: 'herb', name: '冰魄寒潭' },
  // 矿石
  { id: 's9', hex: { c: 5, r: 3 }, tier: 2, kind: 'vein', name: '寒铁矿脉' },
  { id: 's10', hex: { c: 8, r: 18 }, tier: 3, kind: 'vein', name: '玄铁深坑' },
  { id: 's11', hex: { c: 23, r: 5 }, tier: 2, kind: 'vein', name: '北岭铁矿' },
  { id: 's12', hex: { c: 33, r: 10 }, tier: 2, kind: 'vein', name: '剑门矿' },
  { id: 's13', hex: { c: 46, r: 7 }, tier: 3, kind: 'vein', name: '焰山矿脉' },
  { id: 's14', hex: { c: 36, r: 20 }, tier: 2, kind: 'vein', name: '中州灵矿' },
  { id: 's15', hex: { c: 47, r: 26 }, tier: 4, kind: 'vein', name: '地心玄金' },
  { id: 's16', hex: { c: 12, r: 30 }, tier: 1, kind: 'vein', name: '南疆铜矿' },
  { id: 's17', hex: { c: 55, r: 18 }, tier: 4, kind: 'vein', name: '天外陨坑' },
  // 兽材
  { id: 's18', hex: { c: 21, r: 8 }, tier: 2, kind: 'beast', name: '火鸦巢' },
  { id: 's19', hex: { c: 38, r: 30 }, tier: 3, kind: 'beast', name: '蛟龙潭' },
  { id: 's20', hex: { c: 30, r: 33 }, tier: 2, kind: 'beast', name: '兽骨原' },
  { id: 's21', hex: { c: 44, r: 12 }, tier: 3, kind: 'beast', name: '妖狼谷' },
  { id: 's22', hex: { c: 9, r: 6 }, tier: 1, kind: 'beast', name: '雪狼坡' },
  { id: 's23', hex: { c: 50, r: 36 }, tier: 4, kind: 'beast', name: '真龙巢' },
  { id: 's24', hex: { c: 17, r: 31 }, tier: 2, kind: 'beast', name: '蛊兽林' },
  // 灵玉
  { id: 's25', hex: { c: 7, r: 16 }, tier: 2, kind: 'jade', name: '青玉坑' },
  { id: 's26', hex: { c: 15, r: 24 }, tier: 2, kind: 'jade', name: '灵玉矿' },
  { id: 's27', hex: { c: 28, r: 22 }, tier: 3, kind: 'jade', name: '云梦玉髓' },
  { id: 's28', hex: { c: 33, r: 16 }, tier: 4, kind: 'jade', name: '地宝玉脉' },
  { id: 's29', hex: { c: 53, r: 8 }, tier: 3, kind: 'jade', name: '天晶崖' },
  { id: 's30', hex: { c: 18, r: 36 }, tier: 2, kind: 'jade', name: '南疆玉洞' },
  { id: 's31', hex: { c: 49, r: 30 }, tier: 4, kind: 'jade', name: '幽冥玉矿' },
  // 遗物
  { id: 's32', hex: { c: 43, r: 22 }, tier: 3, kind: 'relic', name: '古战场遗址' },
  { id: 's33', hex: { c: 34, r: 24 }, tier: 2, kind: 'relic', name: '残符坑' },
  { id: 's34', hex: { c: 20, r: 33 }, tier: 2, kind: 'relic', name: '巫神祭坛' },
  { id: 's35', hex: { c: 54, r: 34 }, tier: 4, kind: 'relic', name: '九幽古渡' },
  { id: 's36', hex: { c: 16, r: 18 }, tier: 1, kind: 'relic', name: '旧庙' },
  // v0.5 东海 / 南荒 / 边陲新增节点
  { id: 's37', hex: { c: 62, r: 6 }, tier: 3, kind: 'herb', name: '东海灵圃' },
  { id: 's38', hex: { c: 68, r: 28 }, tier: 4, kind: 'vein', name: '海心玄矿' },
  { id: 's39', hex: { c: 42, r: 40 }, tier: 3, kind: 'beast', name: '赤水兽滩' },
  { id: 's40', hex: { c: 66, r: 37 }, tier: 4, kind: 'jade', name: '潮生玉礁' },
  { id: 's41', hex: { c: 60, r: 42 }, tier: 5, kind: 'relic', name: '沉舟古墓' },
  { id: 's42', hex: { c: 34, r: 44 }, tier: 2, kind: 'herb', name: '瘴林药埔' },
  { id: 's43', hex: { c: 46, r: 40 }, tier: 4, kind: 'vein', name: '血河磁矿' },
  { id: 's44', hex: { c: 56, r: 44 }, tier: 3, kind: 'beast', name: '海渊兽窟' },
  { id: 's45', hex: { c: 69, r: 22 }, tier: 5, kind: 'jade', name: '星枢玉台' },
  { id: 's46', hex: { c: 12, r: 42 }, tier: 3, kind: 'relic', name: '南荒祭柱' },
  { id: 's47', hex: { c: 68, r: 12 }, tier: 2, kind: 'herb', name: '海崖芝田' },
  { id: 's48', hex: { c: 62, r: 18 }, tier: 3, kind: 'vein', name: '潮汐铁矿' },
  { id: 's49', hex: { c: 50, r: 43 }, tier: 2, kind: 'beast', name: '赤蛟浅滩' },
  { id: 's50', hex: { c: 58, r: 8 }, tier: 3, kind: 'jade', name: '断刃玉脉' },
  { id: 's51', hex: { c: 32, r: 40 }, tier: 2, kind: 'relic', name: '南荒旧祠' },
  { id: 's52', hex: { c: 6, r: 38 }, tier: 1, kind: 'herb', name: '黄沙绿洲' },
  { id: 's53', hex: { c: 66, r: 42 }, tier: 3, kind: 'vein', name: '海市暗礁矿' },
  { id: 's54', hex: { c: 66, r: 20 }, tier: 2, kind: 'beast', name: '观星兽台' },
  { id: 's55', hex: { c: 24, r: 42 }, tier: 2, kind: 'jade', name: '南荒玉溪' },
  { id: 's56', hex: { c: 69, r: 10 }, tier: 4, kind: 'relic', name: '太虚沉璧' },
  // v0.6：北溟 / 东溟 / 云州 / 南溟新增资源点
  { id: 's57', hex: { c: 78, r: 8 }, tier: 3, kind: 'herb', name: '云海药田' },
  { id: 's58', hex: { c: 86, r: 16 }, tier: 3, kind: 'vein', name: '东溟玄矿' },
  { id: 's59', hex: { c: 108, r: 10 }, tier: 4, kind: 'jade', name: '潮心玉' },
  { id: 's60', hex: { c: 112, r: 34 }, tier: 3, kind: 'beast', name: '海兽湾' },
  { id: 's61', hex: { c: 116, r: 44 }, tier: 4, kind: 'relic', name: '沉船墓' },
  { id: 's62', hex: { c: 100, r: 50 }, tier: 4, kind: 'herb', name: '云州灵圃' },
  { id: 's63', hex: { c: 92, r: 58 }, tier: 4, kind: 'vein', name: '熔岩铁壁' },
  { id: 's64', hex: { c: 80, r: 62 }, tier: 4, kind: 'beast', name: '赤鳞滩' },
  { id: 's65', hex: { c: 68, r: 56 }, tier: 3, kind: 'jade', name: '南溟玉礁' },
  { id: 's66', hex: { c: 56, r: 68 }, tier: 3, kind: 'herb', name: '瘴海药洲' },
  { id: 's67', hex: { c: 44, r: 70 }, tier: 5, kind: 'relic', name: '古神祭坛' },
  { id: 's68', hex: { c: 32, r: 62 }, tier: 3, kind: 'beast', name: '蛊兽巢' },
  { id: 's69', hex: { c: 22, r: 68 }, tier: 4, kind: 'vein', name: '溟南寒铁' },
  { id: 's70', hex: { c: 14, r: 54 }, tier: 3, kind: 'jade', name: '祖灵玉脉' },
  { id: 's71', hex: { c: 6, r: 62 }, tier: 2, kind: 'herb', name: '沙海绿洲' },
  { id: 's72', hex: { c: 76, r: 50 }, tier: 3, kind: 'vein', name: '黑风矿' },
  { id: 's73', hex: { c: 84, r: 36 }, tier: 3, kind: 'relic', name: '旧仙台' },
  { id: 's74', hex: { c: 96, r: 28 }, tier: 3, kind: 'herb', name: '东海芝岛' },
  { id: 's75', hex: { c: 104, r: 24 }, tier: 4, kind: 'vein', name: '海心玄铁' },
  { id: 's76', hex: { c: 114, r: 56 }, tier: 5, kind: 'jade', name: '金乌玉库' },
  { id: 's77', hex: { c: 88, r: 68 }, tier: 4, kind: 'beast', name: '溟鲲骨原' },
  { id: 's78', hex: { c: 64, r: 72 }, tier: 4, kind: 'relic', name: '海底古城' },
  { id: 's79', hex: { c: 48, r: 56 }, tier: 3, kind: 'vein', name: '南荒火矿' },
  { id: 's80', hex: { c: 38, r: 58 }, tier: 4, kind: 'herb', name: '巫神药林' },
  { id: 's81', hex: { c: 26, r: 44 }, tier: 2, kind: 'beast', name: '荒原兽道' },
  { id: 's82', hex: { c: 54, r: 50 }, tier: 3, kind: 'vein', name: '云州铜山' },
  { id: 's83', hex: { c: 72, r: 38 }, tier: 2, kind: 'jade', name: '幽海玉滩' },
  { id: 's84', hex: { c: 98, r: 8 }, tier: 4, kind: 'herb', name: '北溟雪莲' },
  { id: 's85', hex: { c: 80, r: 16 }, tier: 3, kind: 'beast', name: '冰海妖巢' },
  { id: 's86', hex: { c: 110, r: 18 }, tier: 4, kind: 'relic', name: '沉岛道宫' },
  { id: 's87', hex: { c: 116, r: 52 }, tier: 5, kind: 'vein', name: '海渊星铁' },
  { id: 's88', hex: { c: 92, r: 46 }, tier: 3, kind: 'herb', name: '云门药谷' },
  { id: 's89', hex: { c: 60, r: 48 }, tier: 4, kind: 'vein', name: '南岭玄金' },
  { id: 's90', hex: { c: 42, r: 52 }, tier: 4, kind: 'jade', name: '巫玉矿' },
  { id: 's91', hex: { c: 28, r: 56 }, tier: 4, kind: 'beast', name: '蛊王窟' },
  { id: 's92', hex: { c: 12, r: 68 }, tier: 3, kind: 'relic', name: '南溟旧祠' },
  { id: 's93', hex: { c: 104, r: 62 }, tier: 3, kind: 'herb', name: '盐火灵田' },
  { id: 's94', hex: { c: 100, r: 38 }, tier: 5, kind: 'beast', name: '海龙巢' },
  { id: 's95', hex: { c: 78, r: 72 }, tier: 4, kind: 'jade', name: '溟南玉台' },
  { id: 's96', hex: { c: 34, r: 68 }, tier: 2, kind: 'vein', name: '南海铁矿' },
]

/** 河流：多条水系，从北境/西漠流入海渊；河上每隔几格设渡口 */
const RIVER_CONTROLS: HexCoord[][] = [
  [
    { c: 10, r: 0 },
    { c: 12, r: 4 },
    { c: 14, r: 8 },
    { c: 17, r: 12 },
    { c: 20, r: 16 },
    { c: 23, r: 20 },
    { c: 26, r: 24 },
    { c: 29, r: 28 },
    { c: 32, r: 32 },
    { c: 34, r: 36 },
    { c: 35, r: 39 },
  ],
  [
    { c: 50, r: 0 },
    { c: 49, r: 5 },
    { c: 47, r: 9 },
    { c: 45, r: 13 },
    { c: 43, r: 17 },
    { c: 42, r: 21 },
    { c: 43, r: 25 },
    { c: 44, r: 29 },
    { c: 46, r: 33 },
    { c: 48, r: 36 },
  ],
  [
    { c: 0, r: 20 },
    { c: 4, r: 21 },
    { c: 8, r: 22 },
    { c: 12, r: 23 },
    { c: 16, r: 24 },
    { c: 20, r: 25 },
  ],
  [
    { c: 5, r: 35 },
    { c: 10, r: 34 },
    { c: 15, r: 35 },
    { c: 20, r: 36 },
    { c: 25, r: 35 },
    { c: 30, r: 37 },
    { c: 35, r: 38 },
    { c: 40, r: 41 },
    { c: 45, r: 43 },
    { c: 50, r: 44 },
  ],
  [
    { c: 62, r: 0 },
    { c: 64, r: 5 },
    { c: 66, r: 10 },
    { c: 67, r: 15 },
    { c: 68, r: 20 },
    { c: 68, r: 26 },
    { c: 69, r: 31 },
    { c: 69, r: 37 },
    { c: 68, r: 43 },
  ],
  // v0.6：北溟、东溟与南溟水系
  [
    { c: 78, r: 0 },
    { c: 80, r: 6 },
    { c: 82, r: 12 },
    { c: 83, r: 18 },
    { c: 84, r: 24 },
    { c: 86, r: 30 },
  ],
  [
    { c: 92, r: 2 },
    { c: 94, r: 8 },
    { c: 96, r: 16 },
    { c: 98, r: 24 },
    { c: 100, r: 32 },
    { c: 102, r: 38 },
  ],
  [
    { c: 8, r: 46 },
    { c: 16, r: 48 },
    { c: 24, r: 52 },
    { c: 32, r: 56 },
    { c: 40, r: 60 },
    { c: 48, r: 64 },
    { c: 56, r: 68 },
    { c: 62, r: 72 },
  ],
]

function expandRiver(controls: HexCoord[]): HexCoord[] {
  const out: HexCoord[] = []
  const seen = new Set<string>()
  for (let i = 0; i < controls.length - 1; i++) {
    const segment = hexLine(controls[i], controls[i + 1])
    for (const hex of segment) {
      const key = hexKey(hex)
      if (seen.has(key)) continue
      seen.add(key)
      out.push(hex)
    }
  }
  return out
}

/** 供渲染层画河道的折线（含所有控制点展开后的格子中心） */
export const RIVERS: HexCoord[][] = RIVER_CONTROLS.map(expandRiver)

/** 道路：只影响观感与少量行军加成，不改变寻路合法性 */
export const ROAD_PAIRS: [CityId, CityId][] = [
  ['tianshu', 'linjiang'],
  ['tianshu', 'luoxia'],
  ['tianshu', 'yunmeng'],
  ['tianshu', 'jianmen'],
  ['linjiang', 'yunmeng'],
  ['linjiang', 'qingshi'],
  ['linjiang', 'chixiao'],
  ['luoxia', 'qingshi'],
  ['luoxia', 'xuantie'],
  ['yunmeng', 'qingshi'],
  ['chixiao', 'fentian'],
  ['chixiao', 'luoyan'],
  ['fentian', 'luoyan'],
  ['fentian', 'baihong'],
  ['luoyan', 'baiguling'],
  ['wanshou', 'cangwu'],
  ['wanshou', 'shouya'],
  ['cangwu', 'guxi'],
  ['cangwu', 'wushen'],
  ['shouya', 'youming'],
  ['xuantian', 'jianmen'],
  ['xuantian', 'baihong'],
  ['jianmen', 'bailu'],
  ['jianmen', 'luoyun'],
  ['baihong', 'fentian'],
  ['yaowang', 'baicao'],
  ['yaowang', 'xuantie'],
  ['baicao', 'ziyou'],
  ['baicao', 'luoxia'],
  ['youming', 'baiguling'],
  ['youming', 'wangchuan'],
  ['youming', 'shouya'],
  ['ziyou', 'luoyun'],
  ['ziyou', 'qingshi'],
  ['ziyou', 'guxi'],
  ['wushen', 'guxi'],
  ['wangchuan', 'baiguling'],
  // v0.5 东海 / 南荒商路
  ['taiqing', 'zixiao'],
  ['taiqing', 'duanrenya'],
  ['taiqing', 'wanghaizhen'],
  ['zixiao', 'xingshu'],
  ['xingshu', 'wanghaizhen'],
  ['xingshu', 'haishi'],
  ['xingshu', 'guanlan'],
  ['guanlan', 'wangchuan'],
  ['guanlan', 'haishi'],
  ['jinwu', 'haishi'],
  ['jinwu', 'shouya'],
  ['jinwu', 'youming'],
  ['chishui', 'xuehe'],
  ['chishui', 'wanshou'],
  ['xuehe', 'shouya'],
  ['xuehe', 'jinwu'],
  ['nanhuangji', 'cangwu'],
  ['nanhuangji', 'chishui'],
  ['huangsha', 'wushen'],
  ['duanrenya', 'fentian'],
  ['duanrenya', 'baihong'],
  ['wanghaizhen', 'haishi'],
  // v0.6 新域商路
  ['tianshu', 'qingxi'],
  ['linjiang', 'qingxi'],
  ['tianshu', 'cuizhu'],
  ['luoxia', 'cuizhu'],
  ['qingxi', 'cuizhu'],
  ['chixiao', 'chiyan'],
  ['fentian', 'chiyan'],
  ['chixiao', 'zhurong'],
  ['chiyan', 'zhurong'],
  ['xuantian', 'hanjiang'],
  ['xuantian', 'beiling'],
  ['baihong', 'beiling'],
  ['hanjiang', 'beiling'],
  ['yaowang', 'qingnang'],
  ['baicao', 'qingnang'],
  ['danxia', 'heifeng'],
  ['danxia', 'guanlan'],
  ['danxia', 'xingshu'],
  ['youyuan', 'guimen'],
  ['youyuan', 'xingye'],
  ['guimen', 'chishui'],
  ['guimen', 'luohun'],
  ['baiye', 'yanji'],
  ['baiye', 'canglang'],
  ['baiye', 'chaosheng'],
  ['dukou', 'guanlan'],
  ['dukou', 'yanji'],
  ['zuyin', 'wushen'],
  ['zuyin', 'guxi'],
  ['zuyin', 'wugu'],
  ['wugu', 'huangsha'],
  ['chaosheng', 'canglang'],
  ['yunjing', 'xingye'],
  ['yunjing', 'youyuan'],
  ['yanji', 'yunmen'],
  ['yanji', 'duanrenya'],
  ['xingye', 'jinzhou'],
  ['xingye', 'guimen'],
  ['xuepu', 'chishui'],
  ['xuepu', 'hongya'],
  ['hongya', 'jinwu'],
  ['hongya', 'yanhuo'],
  ['jinzhou', 'yanhuo'],
  ['shoulie', 'hongya'],
  ['shoulie', 'gumu'],
  ['langya', 'wanshou'],
  ['langya', 'cangwu'],
  ['heifeng', 'yunmen'],
  ['heifeng', 'danxia'],
  ['gumu', 'zuyin'],
  ['luohun', 'jinzhou'],
  ['luohun', 'yanhuo'],
  ['yunmen', 'yanji'],
  ['canglang', 'baiye'],
]

function noise(c: number, r: number): number {
  return (
    Math.sin(c * 0.17 + r * 0.21) * 0.42 +
    Math.sin(c * 0.07 - r * 0.13) * 0.35 +
    Math.sin((c + r) * 0.05) * 0.23
  )
}

/** 基础地形（不含人工特征）；真正的图以 TERRAIN_GRID 为准 */
export function terrainAt(c: number, r: number): TerrainKey {
  if (c >= MAP_COLS - 2 || r >= MAP_ROWS - 1) return 'abyss'
  if (c < 0 || r < 0) return 'abyss'
  // 极北：终年雪线，偶尔露出黑山
  if (r <= 6) return noise(c, r) > 0.35 ? 'mountain' : 'snow'
  // 西漠
  if (c <= 12 && r >= 8 && r <= 34) return noise(c, r) > 0.25 ? 'desert' : 'plain'
  // 南溟：火山、瘴林与兽原
  if (r >= 50) {
    if (c <= 20) return noise(c, r) > 0.2 ? 'desert' : 'plain'
    const n = noise(c, r)
    if (n > 0.55) return 'volcano'
    if (n > 0.35) return 'mountain'
    if (n > 0.05) return 'forest'
    if (n < -0.35) return 'swamp'
    return 'beastplain'
  }
  // 南疆 / 南荒
  if (r >= 31) {
    const n = noise(c, r)
    if (n > 0.5) return 'mountain'
    if (n > 0.1) return 'forest'
    if (n < -0.25) return 'swamp'
    return 'beastplain'
  }
  // 东溟：破碎海岸与岛屿，低洼处是海
  if (c >= 90) {
    const n = noise(c, r)
    if (n > 0.62) return 'mountain'
    if (n > 0.36) return 'hill'
    if (n > 0.02) return 'forest'
    if (n < -0.34) return 'lake'
    return 'plain'
  }
  // 东境 / 云州西缘
  if (c >= 74) return noise(c, r) > 0.3 ? 'forest' : 'hill'
  if (c >= 44 && r >= 8 && r <= 26) return noise(c, r) > 0.3 ? 'forest' : 'hill'
  const n = noise(c, r)
  if (n > 0.62) return 'peak'
  if (n > 0.42) return 'mountain'
  if (n > 0.2) return 'hill'
  if (n > 0) return 'forest'
  if (n < -0.55) return 'beastplain'
  return 'plain'
}

function inBounds(c: number, r: number): boolean {
  return c >= 0 && c < MAP_COLS && r >= 0 && r < MAP_ROWS
}

function setTile(grid: TerrainKey[][], hex: HexCoord, key: TerrainKey): void {
  if (!inBounds(hex.c, hex.r)) return
  grid[hex.r][hex.c] = key
}

function paintDisc(grid: TerrainKey[][], center: HexCoord, radius: number, key: TerrainKey): void {
  for (let r = center.r - radius; r <= center.r + radius; r++) {
    for (let c = center.c - radius; c <= center.c + radius; c++) {
      if (!inBounds(c, r)) continue
      if (hexDistance({ c, r }, center) <= radius) grid[r][c] = key
    }
  }
}

function paintRange(grid: TerrainKey[][], controls: HexCoord[], peakEvery: number): void {
  let index = 0
  for (let i = 0; i < controls.length - 1; i++) {
    for (const hex of hexLine(controls[i], controls[i + 1])) {
      index += 1
      setTile(grid, hex, index % peakEvery === 0 ? 'peak' : 'mountain')
      // 山脉再加宽一格，形成真正的屏障
      for (const neighbor of hexNeighbors(hex)) {
        if (!inBounds(neighbor.c, neighbor.r)) continue
        if (grid[neighbor.r][neighbor.c] === 'abyss' || grid[neighbor.r][neighbor.c] === 'river') continue
        if (index % 3 === 0 && grid[neighbor.r][neighbor.c] !== 'peak') {
          grid[neighbor.r][neighbor.c] = index % 6 === 0 ? 'peak' : 'mountain'
        }
      }
    }
  }
}

/** 把城市格与其一环修成可通行，避免城落在湖里/河心 */
function clearCityRing(grid: TerrainKey[][]): void {
  for (const city of CITY_SEEDS) {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const c = city.hex.c + dc
        const r = city.hex.r + dr
        if (!inBounds(c, r)) continue
        const key = grid[r][c]
        if (key === 'peak') grid[r][c] = 'mountain'
        else if (key === 'lake' || key === 'abyss') grid[r][c] = 'plain'
        else if (key === 'river') grid[r][c] = 'ford'
      }
    }
    const self = grid[city.hex.r][city.hex.c]
    if (self === 'peak') grid[city.hex.r][city.hex.c] = 'hill'
    else if (self === 'lake' || self === 'abyss') grid[city.hex.r][city.hex.c] = 'plain'
    else if (self === 'river') grid[city.hex.r][city.hex.c] = 'ford'
  }
}

interface QueueNode {
  hex: HexCoord
  cost: number
  /** A* 优先级；地图生成时的连通性修复用 */
  priority?: number
}

function queuePriority(node: QueueNode): number {
  return node.priority ?? node.cost
}

/** 简易二叉堆，地图生成与寻路共用 */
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
      if (queuePriority(this.items[parent]) <= queuePriority(this.items[index])) break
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
      if (left < this.items.length && queuePriority(this.items[left]) < queuePriority(this.items[smallest])) smallest = left
      if (right < this.items.length && queuePriority(this.items[right]) < queuePriority(this.items[smallest])) smallest = right
      if (smallest === index) break
      ;[this.items[smallest], this.items[index]] = [this.items[index], this.items[smallest]]
      index = smallest
    }
    return top
  }
}

/**
 * 连通性修复：从已连通城出发，为最近的未连通城修一条「最像路」的通道。
 * 可通行地代价 1，不可通行地代价 40，因此会尽量绕行；实在要穿过时，
 * 河流变渡口、山峰变山口、湖/海变陆桥。
 */
function carveConnection(grid: TerrainKey[][], from: HexCoord, to: HexCoord): void {
  const startKey = hexKey(from)
  const goalKey = hexKey(to)
  const best = new Map<string, number>()
  const previous = new Map<string, HexCoord>()
  const heap = new MinHeap()
  best.set(startKey, 0)
  heap.push({ hex: from, cost: 0, priority: hexDistance(from, to) })

  while (heap.size > 0) {
    const node = heap.pop()
    if (!node) break
    const key = hexKey(node.hex)
    if ((best.get(key) ?? Number.POSITIVE_INFINITY) < node.cost) continue
    if (key === goalKey) break
    for (const neighbor of hexNeighbors(node.hex)) {
      if (!inBounds(neighbor.c, neighbor.r)) continue
      const terrain = TERRAINS_MAP[grid[neighbor.r][neighbor.c]]
      const step = terrain.passable ? Math.max(1, terrain.moveCost) : 40
      const nextCost = node.cost + step
      const neighborKey = hexKey(neighbor)
      if (nextCost >= (best.get(neighborKey) ?? Number.POSITIVE_INFINITY)) continue
      best.set(neighborKey, nextCost)
      previous.set(neighborKey, node.hex)
      heap.push({ hex: neighbor, cost: nextCost, priority: nextCost + hexDistance(neighbor, to) })
    }
  }

  let cursor: HexCoord | undefined = to
  let guard = 0
  while (cursor && hexKey(cursor) !== startKey && guard < MAP_COLS * MAP_ROWS) {
    guard += 1
    const key = hexKey(cursor)
    const terrain = TERRAINS_MAP[grid[cursor.r][cursor.c]]
    if (!terrain.passable) {
      const original = grid[cursor.r][cursor.c]
      if (original === 'river') grid[cursor.r][cursor.c] = 'ford'
      else if (original === 'peak') grid[cursor.r][cursor.c] = 'mountain'
      else if (original === 'lake') grid[cursor.r][cursor.c] = 'ford'
      else grid[cursor.r][cursor.c] = 'plain'
    }
    cursor = previous.get(key)
  }
}

/** 地图生成阶段的静态地形查询；避免与 terrain.ts 的 TERRAIN_GRID 循环依赖 */
const TERRAINS_MAP: Record<TerrainKey, { passable: boolean; moveCost: number }> = {
  plain: { passable: true, moveCost: 1 },
  forest: { passable: true, moveCost: 1.5 },
  hill: { passable: true, moveCost: 1.5 },
  mountain: { passable: true, moveCost: 2.5 },
  peak: { passable: false, moveCost: 99 },
  lake: { passable: false, moveCost: 99 },
  river: { passable: false, moveCost: 99 },
  ford: { passable: true, moveCost: 2 },
  swamp: { passable: true, moveCost: 3 },
  desert: { passable: true, moveCost: 2 },
  snow: { passable: true, moveCost: 2 },
  volcano: { passable: true, moveCost: 3 },
  beastplain: { passable: true, moveCost: 1.5 },
  spiritvein: { passable: true, moveCost: 1.5 },
  ruin: { passable: true, moveCost: 2 },
  abyss: { passable: false, moveCost: 99 },
}

function reachableFrom(grid: TerrainKey[][], start: HexCoord): Set<string> {
  const seen = new Set<string>()
  const queue: HexCoord[] = [start]
  seen.add(hexKey(start))
  while (queue.length > 0) {
    const current = queue.shift() as HexCoord
    for (const neighbor of hexNeighbors(current)) {
      if (!inBounds(neighbor.c, neighbor.r)) continue
      const key = hexKey(neighbor)
      if (seen.has(key)) continue
      if (!TERRAINS_MAP[grid[neighbor.r][neighbor.c]].passable) continue
      seen.add(key)
      queue.push(neighbor)
    }
  }
  return seen
}

function ensureCityConnectivity(grid: TerrainKey[][]): void {
  const connected: HexCoord[] = [CITY_SEEDS[0].hex]
  const reachable = reachableFrom(grid, CITY_SEEDS[0].hex)
  const rest = CITY_SEEDS.slice(1).map((city) => city.hex)
  let guard = 0
  while (rest.length > 0 && guard < CITY_SEEDS.length * 3) {
    guard += 1
    let bestIndex = 0
    let bestFrom = connected[0]
    let bestDistance = Number.POSITIVE_INFINITY
    for (let i = 0; i < rest.length; i++) {
      for (const origin of connected) {
        const distance = hexDistance(origin, rest[i])
        if (distance < bestDistance) {
          bestDistance = distance
          bestFrom = origin
          bestIndex = i
        }
      }
    }
    const target = rest[bestIndex]
    carveConnection(grid, bestFrom, target)
    rest.splice(bestIndex, 1)
    connected.push(target)
    const nowReachable = reachableFrom(grid, CITY_SEEDS[0].hex)
    for (const key of nowReachable) reachable.add(key)
  }
  // 二次兜底：把仍然不可达的碎片逐格连到最近可达格
  for (const hex of rest) {
    if (reachable.has(hexKey(hex))) continue
    let best: HexCoord | null = null
    let bestDistance = Number.POSITIVE_INFINITY
    for (const key of reachable) {
      const [c, r] = key.split(',').map(Number)
      const distance = hexDistance({ c, r }, hex)
      if (distance < bestDistance) {
        bestDistance = distance
        best = { c, r }
      }
    }
    if (best) carveConnection(grid, best, hex)
  }
}

/** 人工特征叠加后的完整地图；模块级只生成一次 */
export function generateTerrain(): TerrainKey[][] {
  const grid: TerrainKey[][] = []
  for (let r = 0; r < MAP_ROWS; r++) {
    const row: TerrainKey[] = []
    for (let c = 0; c < MAP_COLS; c++) row.push(terrainAt(c, r))
    grid.push(row)
  }

  // 1. 湖泊
  paintDisc(grid, { c: 19, r: 27 }, 1, 'lake')
  paintDisc(grid, { c: 27, r: 3 }, 1, 'lake')
  paintDisc(grid, { c: 52, r: 26 }, 1, 'lake')
  paintDisc(grid, { c: 3, r: 18 }, 1, 'lake')
  paintDisc(grid, { c: 56, r: 22 }, 1, 'lake')
  paintDisc(grid, { c: 34, r: 38 }, 1, 'lake')
  paintDisc(grid, { c: 20, r: 42 }, 1, 'lake')
  // v0.6：新域湖泊与内海
  paintDisc(grid, { c: 86, r: 20 }, 2, 'lake')
  paintDisc(grid, { c: 102, r: 12 }, 1, 'lake')
  paintDisc(grid, { c: 110, r: 40 }, 1, 'lake')
  paintDisc(grid, { c: 30, r: 62 }, 2, 'lake')
  paintDisc(grid, { c: 60, r: 70 }, 1, 'lake')
  paintDisc(grid, { c: 100, r: 56 }, 1, 'lake')

  // 2. 山脉（每隔几格出现一座不可通行的通天峰）
  paintRange(grid, [{ c: 18, r: 4 }, { c: 22, r: 6 }, { c: 26, r: 5 }, { c: 30, r: 4 }, { c: 34, r: 5 }, { c: 38, r: 7 }, { c: 42, r: 6 }], 6)
  paintRange(grid, [{ c: 8, r: 10 }, { c: 6, r: 14 }, { c: 7, r: 18 }, { c: 5, r: 22 }, { c: 4, r: 26 }, { c: 6, r: 30 }], 7)
  paintRange(grid, [{ c: 20, r: 13 }, { c: 23, r: 14 }, { c: 27, r: 13 }, { c: 31, r: 14 }, { c: 34, r: 15 }], 6)
  paintRange(grid, [{ c: 44, r: 9 }, { c: 47, r: 11 }, { c: 50, r: 10 }, { c: 53, r: 12 }], 5)
  paintRange(grid, [{ c: 14, r: 31 }, { c: 18, r: 33 }, { c: 22, r: 32 }, { c: 26, r: 35 }, { c: 30, r: 34 }], 6)
  // v0.6：北溟 / 东溟 / 云州 / 南溟山脉
  paintRange(grid, [{ c: 74, r: 4 }, { c: 78, r: 9 }, { c: 82, r: 6 }, { c: 86, r: 12 }, { c: 90, r: 8 }, { c: 94, r: 14 }], 6)
  paintRange(grid, [{ c: 92, r: 26 }, { c: 96, r: 30 }, { c: 100, r: 27 }, { c: 104, r: 32 }, { c: 108, r: 28 }, { c: 112, r: 34 }], 6)
  paintRange(grid, [{ c: 78, r: 42 }, { c: 84, r: 40 }, { c: 90, r: 44 }, { c: 96, r: 41 }, { c: 102, r: 46 }, { c: 108, r: 43 }], 5)
  paintRange(grid, [{ c: 12, r: 52 }, { c: 18, r: 50 }, { c: 24, r: 54 }, { c: 30, r: 51 }, { c: 36, r: 56 }, { c: 42, r: 54 }], 6)
  paintRange(grid, [{ c: 52, r: 58 }, { c: 58, r: 62 }, { c: 64, r: 58 }, { c: 70, r: 63 }, { c: 76, r: 60 }], 5)

  // 3. 火山与地火
  paintDisc(grid, { c: 48, r: 14 }, 2, 'volcano')
  paintDisc(grid, { c: 51, r: 11 }, 1, 'volcano')
  paintDisc(grid, { c: 50, r: 58 }, 2, 'volcano')
  paintDisc(grid, { c: 70, r: 62 }, 2, 'volcano')
  paintDisc(grid, { c: 94, r: 58 }, 1, 'volcano')

  // 4. 灵脉与古战场
  for (const hex of [
    { c: 24, r: 19 },
    { c: 33, r: 15 },
    { c: 12, r: 25 },
    { c: 38, r: 30 },
    { c: 46, r: 20 },
    { c: 29, r: 9 },
    { c: 63, r: 24 },
    { c: 40, r: 43 },
    // v0.6：新域灵脉
    { c: 88, r: 12 },
    { c: 104, r: 20 },
    { c: 96, r: 38 },
    { c: 90, r: 50 },
    { c: 58, r: 52 },
    { c: 34, r: 60 },
    { c: 20, r: 64 },
  ]) {
    paintDisc(grid, hex, 1, 'spiritvein')
  }
  for (const hex of [
    { c: 40, r: 26 },
    { c: 18, r: 34 },
    { c: 52, r: 18 },
    { c: 8, r: 8 },
    { c: 46, r: 41 },
    { c: 12, r: 43 },
    // v0.6：新域古战场
    { c: 82, r: 30 },
    { c: 98, r: 44 },
    { c: 76, r: 54 },
    { c: 46, r: 58 },
    { c: 24, r: 56 },
    { c: 108, r: 52 },
  ]) {
    paintDisc(grid, hex, 1, 'ruin')
  }

  // 5. 河流与渡口：河面不可通行，每隔 3 格留一处渡口
  for (const river of RIVERS) {
    for (let i = 0; i < river.length; i++) {
      setTile(grid, river[i], i % 3 === 1 ? 'ford' : 'river')
    }
  }

  // 6. 城市一环可通行
  clearCityRing(grid)

  // 6.5 秘境落点必须可站：湖泊 / 海渊改为陆地，山峰改为山口
  for (const dungeon of DUNGEON_SEEDS) {
    const key = grid[dungeon.hex.r]?.[dungeon.hex.c]
    if (!key) continue
    if (!TERRAINS_MAP[key].passable) {
      grid[dungeon.hex.r][dungeon.hex.c] =
        key === 'river' ? 'ford' : key === 'peak' ? 'mountain' : 'plain'
    }
  }

  // 7. 连通性修复
  ensureCityConnectivity(grid)

  return grid
}

/** 模块级只生成一次，纯静态数据 */
export const TERRAIN_GRID: TerrainKey[][] = generateTerrain()

export function terrainAtHex(h: HexCoord): TerrainKey {
  if (h.r < 0 || h.r >= MAP_ROWS || h.c < 0 || h.c >= MAP_COLS) return 'abyss'
  return TERRAIN_GRID[h.r][h.c]
}

/** 城市格是否可通行（地图生成后的硬约束） */
export function isCityHexPassable(h: HexCoord): boolean {
  const terrain = terrainAtHex(h)
  return TERRAINS_MAP[terrain].passable
}

/** 地图上可通行格数量，测试与调试用 */
export function passableTileCount(): number {
  let count = 0
  for (let r = 0; r < MAP_ROWS; r++) {
    for (let c = 0; c < MAP_COLS; c++) {
      if (TERRAINS_MAP[TERRAIN_GRID[r][c]].passable) count += 1
    }
  }
  return count
}
