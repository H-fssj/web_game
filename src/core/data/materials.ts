/**
 * 具名材料表 —— v0.3 材料系统的单一数据源。
 *
 * 5 阶 × 5 类 = 25 种材料；阶决定稀有度，类决定用途与来源：
 * 灵草炼丹、矿石炼器、兽材护甲、灵玉饰品、遗物高阶配方。
 *
 * 配方与突破只写「阶 + 可选类 + 数量」，由这里解析到具体材料，
 * 因此加一种材料不需要改任何结算代码。
 */
import type { MaterialId, MaterialKind, MaterialRequirement, MaterialStock } from '../types'

export interface MaterialDef {
  id: MaterialId
  name: string
  tier: 1 | 2 | 3 | 4 | 5
  kind: MaterialKind
  /** 坊市基准价（灵石/份）；难度与商路条件会再乘系数 */
  value: number
  desc: string
  /** 主要获取途径，仓库面板展示 */
  sources: string[]
}

export const MATERIAL_KIND_NAMES: Record<MaterialKind, string> = {
  herb: '灵草',
  ore: '矿石',
  beast: '兽材',
  jade: '灵玉',
  relic: '遗物',
}

export const MATERIAL_KIND_COLORS: Record<MaterialKind, string> = {
  herb: '#6fd3a8',
  ore: '#9aa7b0',
  beast: '#c9866a',
  jade: '#8a6fb0',
  relic: '#c9a961',
}

export const MATERIAL_KINDS: MaterialKind[] = ['herb', 'ore', 'beast', 'jade', 'relic']

/** 阶基础价；实际价格再乘类别系数 */
const TIER_BASE_VALUE: Record<number, number> = { 1: 120, 2: 380, 3: 1200, 4: 3800, 5: 11000 }
const KIND_VALUE_MULT: Record<MaterialKind, number> = { herb: 1, ore: 1, beast: 1.1, jade: 1.25, relic: 1.6 }

/** 同阶材料在「按阶消耗」时的优先级：先消耗常见类，遗物留到最后 */
export const CONSUME_KIND_ORDER: MaterialKind[] = ['herb', 'ore', 'beast', 'jade', 'relic']

function mat(
  tier: 1 | 2 | 3 | 4 | 5,
  kind: MaterialKind,
  name: string,
  desc: string,
  sources: string[],
): MaterialDef {
  const id = kind.charAt(0) + tier
  return {
    id,
    name,
    tier,
    kind,
    value: Math.round((TIER_BASE_VALUE[tier] * KIND_VALUE_MULT[kind]) / 10) * 10,
    desc,
    sources,
  }
}

const HERB_SOURCES = ['资源点·药田', '秘境·灵墟', '随机事件', '坊市']
const ORE_SOURCES = ['资源点·矿脉', '秘境·万骨窟', '坊市', '随机事件']
const BEAST_SOURCES = ['资源点·兽巢', '秘境·万骨窟', '妖兽袭城', '坊市']
const JADE_SOURCES = ['资源点·玉坑', '秘境·寒渊', '坊市', '随机事件']
const RELIC_SOURCES = ['秘境·天机阁', '秘境·九幽渡', '古战场', '随机事件']

const LIST: MaterialDef[] = [
  mat(1, 'herb', '凡草', '山野间最常见的草药，药性温和，是新手丹师的第一课。', HERB_SOURCES),
  mat(2, 'herb', '赤霞草', '叶脉泛赤，向阳而生，可调和火属丹药。', HERB_SOURCES),
  mat(3, 'herb', '九叶灵芝', '一株九叶，百年成材，丹方中的君药。', HERB_SOURCES),
  mat(4, 'herb', '冰魄雪莲', '生于极寒冰隙，花瓣凝霜，能护经脉。', HERB_SOURCES),
  mat(5, 'herb', '太初神木', '传说开天辟地时留下的第一株灵木，一叶可续命。', HERB_SOURCES),
  mat(1, 'ore', '凡铁', '最常见的凡铁，胜在量足，适合练手。', ORE_SOURCES),
  mat(2, 'ore', '寒铁', '北境寒潭底所产，锻打时自带寒气。', ORE_SOURCES),
  mat(3, 'ore', '玄铁', '沉重异常，寻常炉火难化，需地火淬炼。', ORE_SOURCES),
  mat(4, 'ore', '地心玄金', '地脉深处凝结的金精，可承载高阶阵纹。', ORE_SOURCES),
  mat(5, 'ore', '天外陨铁', '天外坠星的核心，百年难遇一寸。', ORE_SOURCES),
  mat(1, 'beast', '兽皮', '寻常妖兽的皮毛，柔韧耐磨。', BEAST_SOURCES),
  mat(2, 'beast', '妖骨', '妖兽骨骼，骨中残留一丝妖力。', BEAST_SOURCES),
  mat(3, 'beast', '妖丹', '妖兽内丹，凝聚一身精元，是护甲与丹药的珍材。', BEAST_SOURCES),
  mat(4, 'beast', '蛟龙鳞', '蛟龙褪下的逆鳞，刀剑难伤。', BEAST_SOURCES),
  mat(5, 'beast', '真龙血', '真龙心头一滴精血，可洗髓伐骨。', BEAST_SOURCES),
  mat(1, 'jade', '青玉', '寻常灵玉，温润养气，多用于低阶饰品。', JADE_SOURCES),
  mat(2, 'jade', '灵玉髓', '玉脉中心凝结的髓液，灵气自生。', JADE_SOURCES),
  mat(3, 'jade', '玄玉', '玄色深沉的古玉，可镇心魔。', JADE_SOURCES),
  mat(4, 'jade', '地宝玉', '地脉孕育的玉中王者，一玉可镇一城风水。', JADE_SOURCES),
  mat(5, 'jade', '天晶', '天穹碎片凝成的晶石，内藏一线天机。', JADE_SOURCES),
  mat(1, 'relic', '古符残片', '上古符箓的残角，字迹已不可辨。', RELIC_SOURCES),
  mat(2, 'relic', '灵墟遗物', '灵墟断壁中拾得的旧物，尚存微弱道韵。', RELIC_SOURCES),
  mat(3, 'relic', '道韵结晶', '大能论道时逸散的道韵凝成，可助悟道。', RELIC_SOURCES),
  mat(4, 'relic', '仙宫残器', '悬空仙宫崩落的一角，机关纹路仍在运转。', RELIC_SOURCES),
  mat(5, 'relic', '混沌源石', '九幽渡底捞出的源石，传说能改命格。', RELIC_SOURCES),
]

export const MATERIALS: Record<MaterialId, MaterialDef> = Object.fromEntries(
  LIST.map((def) => [def.id, def]),
)

export const MATERIAL_IDS: MaterialId[] = LIST.map((def) => def.id)

export const MATERIALS_BY_TIER: Record<number, MaterialId[]> = {}
export const MATERIALS_BY_KIND: Record<MaterialKind, MaterialId[]> = {
  herb: [],
  ore: [],
  beast: [],
  jade: [],
  relic: [],
}
for (const def of LIST) {
  ;(MATERIALS_BY_TIER[def.tier] ??= []).push(def.id)
  MATERIALS_BY_KIND[def.kind].push(def.id)
}

export function materialDef(id: MaterialId): MaterialDef | null {
  return MATERIALS[id] ?? null
}

export function materialName(id: MaterialId): string {
  return MATERIALS[id]?.name ?? id
}

export function materialColor(id: MaterialId): string {
  const def = MATERIALS[id]
  return def ? MATERIAL_KIND_COLORS[def.kind] : '#8b948c'
}

/** 某阶（可限定类别）的材料 ID 列表 */
export function materialIdsOf(tier: number, kind?: MaterialKind): MaterialId[] {
  if (kind) return MATERIALS_BY_KIND[kind].filter((id) => MATERIALS[id].tier === tier)
  return MATERIALS_BY_TIER[tier] ?? []
}

/** 库存里满足某需求的份数 */
export function countRequirement(stock: MaterialStock, req: MaterialRequirement): number {
  let total = 0
  for (const id of materialIdsOf(req.tier, req.kind)) total += stock[id] ?? 0
  return total
}

export function canPayRequirements(stock: MaterialStock, reqs: MaterialRequirement[]): boolean {
  // 同一阶不同需求可能重叠，先做一份临时账本再判断
  const ledger: MaterialStock = { ...stock }
  for (const req of reqs) {
    let need = req.count
    for (const id of materialIdsOf(req.tier, req.kind)) {
      if (need <= 0) break
      const take = Math.min(need, ledger[id] ?? 0)
      ledger[id] = (ledger[id] ?? 0) - take
      need -= take
    }
    if (need > 0) return false
  }
  return true
}

/**
 * 扣除需求；成功返回 true。
 * 按「常见类优先、遗物最后」的顺序扣，避免把高阶遗物浪费在普通配方上。
 */
export function consumeRequirements(stock: MaterialStock, reqs: MaterialRequirement[]): boolean {
  if (!canPayRequirements(stock, reqs)) return false
  for (const req of reqs) {
    let need = req.count
    const kinds = req.kind ? [req.kind] : CONSUME_KIND_ORDER
    for (const kind of kinds) {
      if (need <= 0) break
      for (const id of materialIdsOf(req.tier, kind)) {
        if (need <= 0) break
        const have = stock[id] ?? 0
        if (have <= 0) continue
        const take = Math.min(need, have)
        stock[id] = have - take
        need -= take
      }
    }
  }
  return true
}

export function addMaterial(stock: MaterialStock, id: MaterialId, amount: number): void {
  if (amount <= 0) return
  stock[id] = (stock[id] ?? 0) + amount
}

/** 库存总份数 */
export function totalMaterials(stock: MaterialStock): number {
  return Object.values(stock).reduce((sum, amount) => sum + Math.max(0, amount), 0)
}

/** 按阶汇总，用于突破需求与旧档迁移 */
export function tierTotals(stock: MaterialStock): Record<number, number> {
  const totals: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
  for (const [id, amount] of Object.entries(stock)) {
    const def = MATERIALS[id]
    if (!def) continue
    totals[def.tier] = (totals[def.tier] ?? 0) + Math.max(0, amount)
  }
  return totals
}

/** 需求的一行文字：「2 阶灵草 ×2」/「3 阶材料 ×1」 */
export function describeRequirement(req: MaterialRequirement): string {
  const kind = req.kind ? MATERIAL_KIND_NAMES[req.kind] : '材料'
  return req.tier + ' 阶' + kind + ' ×' + req.count
}

/** 集市等级可购买的阶数上限；0 表示没有集市 */
export function marketTierCap(level: number): number {
  if (level >= 3) return 5
  if (level >= 2) return 4
  if (level >= 1) return 2
  return 0
}

/** 出售价 = 买入价 × 55%，至少 1 */
export function sellPriceOf(def: MaterialDef, priceMultiplier: number): number {
  return Math.max(1, Math.round(def.value * priceMultiplier * 0.55))
}

