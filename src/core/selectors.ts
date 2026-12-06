/**
 * 派生数据层。
 *
 * 规则：**所有界面上的数字都从这里取**，sim 结算也用同一批函数，
 * 保证「面板上写的」和「回合结算的」永远一致。
 * 这里不修改状态，纯函数。
 */
import type {
  BuildingKey,
  Character,
  City,
  CityId,
  CityLevel,
  Dungeon,
  EquipSlot,
  FactionId,
  GameState,
  Item,
  ItemEffect,
  Legion,
  MaterialId,
  MaterialRequirement,
  OfficialRole,
  ResourceSite,
} from './types'
import { BUILDINGS, buildingEffect, buildingMaxLevel, buildingTurns, buildingUpkeep } from './data/buildings'
import { CITY_LEVELS } from './data/cityLevels'
import {
  AUTO_BREAKTHROUGH_MIN_CHANCE,
  BREAKTHROUGH_BASE,
  BREAKTHROUGH_MATERIAL_TIER,
  BREAKTHROUGH_REALM_PENALTY,
  BREAKTHROUGH_STONE,
  REALMS,
  STAGE_NAMES,
  STAGE_POWER_MULT,
  TRIBULATION_DEATH_CHANCE,
  breakthroughMaterialCount,
  isTribulation,
  stageExpNeed,
} from './data/realms'
import { COMPREHENSIONS, ROOTS, sumTraitEffects } from './data/attributes'
import { TERRAINS } from './data/terrain'
import { DUNGEON_COOLDOWN, DUNGEON_MAX_PARTY, DUNGEON_RANGE, dungeonDifficulty } from './data/dungeons'
import { itemEffectAt, recipeOf, type RecipeDef } from './data/items'
import { computeModeModifiers, type ModeModifiers } from './data/modes'
import {
  MATERIALS,
  countRequirement,
  materialDef,
  marketTierCap,
  sellPriceOf,
  tierTotals,
} from './data/materials'
import { charactersInCity } from './state'
import { hexDistance } from './hex'
import { findPath } from './pathfinding'
import { allianceOf, areAllied, diploPair, relationOf } from './diplomacy'
import { SECT_CLIQUES } from './data/sects'
import { techniqueBonuses, type TechniqueBonuses } from './data/techniques'
import { sectPolicyOf, type SectPolicyDef } from './data/policies'
import { legionSupplyPowerMod } from './sim/supply'
import {
  ASCENSION_MATERIAL_COUNT,
  ASCENSION_MATERIAL_TIER,
  ASCENSION_REPUTATION,
  ASCENSION_STONE,
  ASCENSION_TURNS,
  ASCENSION_TRIBULATION_CHANCE,
  EVIL_SACRIFICE_GOAL,
  MANDATE_AVG_LOYALTY,
  MANDATE_CITY_SHARE,
  MANDATE_MIN_CITY_LOYALTY,
  MANDATE_REPUTATION,
  NINE_IMMORTALS_GOAL,
  SACRIFICE_BACKLASH_BASE,
  SACRIFICE_BLOOD,
  SACRIFICE_LOYALTY,
  SACRIFICE_MIN_POP,
  SACRIFICE_POP,
  SACRIFICE_POP_STEP,
} from './data/victories'

/* ------------------------------------------------------------------ */
/* 开局模式                                                            */
/* ------------------------------------------------------------------ */

/** 本局所有难度 / 特殊条件修正。经济、修行、战力、突破、事件、AI 都从这里取。 */
export function modeModifiers(state: GameState): ModeModifiers {
  return computeModeModifiers(state.mode)
}

export function factionIncomeMultiplier(state: GameState, factionId: FactionId | null): number {
  if (!factionId) return 1
  const mods = modeModifiers(state)
  const base = factionId === state.playerId ? mods.playerIncome : mods.aiIncome
  const policy = activeSectPolicy(state, factionId)
  return base * (1 + (policy?.effects.incomePct ?? 0))
}

/** 当前生效的国策；到期立刻失效，不需要额外清理 */
export function activeSectPolicy(state: GameState, factionId: FactionId | null): SectPolicyDef | null {
  if (!factionId) return null
  const politics = state.factions[factionId]?.politics
  if (!politics?.policy) return null
  if (politics.policyUntilTurn < state.turn) return null
  return sectPolicyOf(politics.policy)
}

/** 招揽费用折扣（国策「广纳令」等），返回 0–0.5 */
export function recruitDiscount(state: GameState, factionId: FactionId | null): number {
  const policy = activeSectPolicy(state, factionId)
  return Math.min(0.5, Math.max(0, policy?.effects.recruitPct ?? 0))
}

export function factionCultMultiplier(state: GameState, factionId: FactionId | null): number {
  if (!factionId) return 1
  const mods = modeModifiers(state)
  return factionId === state.playerId ? mods.playerCult : mods.aiCult
}

export function factionPowerMultiplier(state: GameState, factionId: FactionId | null): number {
  if (!factionId) return 1
  const mods = modeModifiers(state)
  return factionId === state.playerId ? mods.playerPower : mods.aiPower
}

export function factionAggressionMultiplier(state: GameState): number {
  return modeModifiers(state).aiAggression
}

/* ------------------------------------------------------------------ */
/* 宗门权斗视图                                                        */
/* ------------------------------------------------------------------ */

export interface SectCliqueView {
  key: keyof typeof SECT_CLIQUES
  name: string
  glyph: string
  color: string
  influence: number
  members: number
  power: number
  agenda: string
  /** 该派影响力 ≥50 时的全宗加成 */
  bonus: { powerPct: number; cultPct: number; loyaltyPerYear: number }
}

export interface SectPoliticsView {
  authority: number
  unrest: number
  coup: { clique: keyof typeof SECT_CLIQUES; name: string; demand: string; deadlineTurn: number } | null
  cliques: SectCliqueView[]
  dominant: keyof typeof SECT_CLIQUES | null
  bonuses: SectBonuses
}

export function sectPoliticsView(state: GameState, factionId: FactionId): SectPoliticsView {
  const faction = state.factions[factionId]
  const politics = faction?.politics
  const cliques: SectCliqueView[] = []
  if (politics) {
    for (const key of Object.keys(SECT_CLIQUES) as Array<keyof typeof SECT_CLIQUES>) {
      const members = Object.values(state.characters).filter(
        (character) => character.factionId === factionId && character.clique === key,
      )
      const def = SECT_CLIQUES[key]
      cliques.push({
        key,
        name: def.name,
        glyph: def.glyph,
        color: def.color,
        influence: Math.round(politics.cliques[key] * 10) / 10,
        members: members.length,
        power: members.reduce((sum, character) => sum + charPower(state, character), 0),
        agenda: def.agenda,
        bonus: def.bonus,
      })
    }
    cliques.sort((a, b) => b.influence - a.influence)
  }
  const bonuses = sectBonuses(state, factionId)
  return {
    authority: politics?.authority ?? 0,
    unrest: politics?.unrest ?? 0,
    coup: politics?.coup
      ? {
          clique: politics.coup.clique,
          name: SECT_CLIQUES[politics.coup.clique].name,
          demand: politics.coup.demand,
          deadlineTurn: politics.coup.deadlineTurn,
        }
      : null,
    cliques,
    dominant: bonuses.dominant,
    bonuses,
  }
}

/* ------------------------------------------------------------------ */
/* 宗门权斗加成                                                        */
/* ------------------------------------------------------------------ */

export interface SectBonuses {
  powerPct: number
  cultPct: number
  loyaltyPerYear: number
  /** v0.6 国策附加 */
  incomePct: number
  defensePct: number
  recruitPct: number
  breakBonus: number
  unrestPerTurn: number
  policy: SectPolicyDef | null
  dominant: keyof typeof SECT_CLIQUES | null
  authority: number
  unrest: number
  coup: boolean
}

/** 当权派系的宗门加成；影响力 ≥50 才生效，避免每回合换派系抖动 */
export function sectBonuses(state: GameState, factionId: FactionId | null): SectBonuses {
  const empty: SectBonuses = {
    powerPct: 0,
    cultPct: 0,
    loyaltyPerYear: 0,
    incomePct: 0,
    defensePct: 0,
    recruitPct: 0,
    breakBonus: 0,
    unrestPerTurn: 0,
    policy: null,
    dominant: null,
    authority: 0,
    unrest: 0,
    coup: false,
  }
  if (!factionId) return empty
  const faction = state.factions[factionId]
  if (!faction?.politics) return empty
  const politics = faction.politics
  let dominant: keyof typeof SECT_CLIQUES | null = null
  let best = 0
  for (const key of Object.keys(SECT_CLIQUES) as Array<keyof typeof SECT_CLIQUES>) {
    if (politics.cliques[key] > best) {
      best = politics.cliques[key]
      dominant = key
    }
  }
  const hasDominant = !!dominant && best >= 50
  const bonus = hasDominant && dominant ? SECT_CLIQUES[dominant].bonus : { powerPct: 0, cultPct: 0, loyaltyPerYear: 0 }
  const policy = activeSectPolicy(state, factionId)
  const policyEffects = policy?.effects ?? {}
  return {
    powerPct: bonus.powerPct + (policyEffects.powerPct ?? 0),
    cultPct: bonus.cultPct + (policyEffects.cultPct ?? 0),
    loyaltyPerYear: bonus.loyaltyPerYear + (policyEffects.loyaltyPerYear ?? 0),
    incomePct: policyEffects.incomePct ?? 0,
    defensePct: policyEffects.defensePct ?? 0,
    recruitPct: policyEffects.recruitPct ?? 0,
    breakBonus: policyEffects.breakBonus ?? 0,
    unrestPerTurn: policyEffects.unrestPerTurn ?? 0,
    policy,
    dominant: hasDominant ? dominant : null,
    authority: politics.authority,
    unrest: politics.unrest,
    coup: !!politics.coup,
  }
}

/* ------------------------------------------------------------------ */
/* 建筑汇总                                                            */
/* ------------------------------------------------------------------ */

export interface BuildingTotals {
  foodPct: number
  taxPct: number
  popCapPct: number
  storagePct: number
  materialPct: number
  detectFlat: number
  defenseFlat: number
  defensePct: number
  cultPct: number
  stoneFlat: number
  loyaltyFlat: number
  loyaltyPerYear: number
  upkeep: number
}

export function cityBuildingTotals(city: City): BuildingTotals {
  const totals: BuildingTotals = {
    foodPct: 0,
    taxPct: 0,
    popCapPct: 0,
    storagePct: 0,
    materialPct: 0,
    detectFlat: 0,
    defenseFlat: 0,
    defensePct: 0,
    cultPct: 0,
    stoneFlat: 0,
    loyaltyFlat: 0,
    loyaltyPerYear: 0,
    upkeep: 0,
  }
  for (const [key, level] of Object.entries(city.buildings)) {
    if (!level || level <= 0) continue
    const def = BUILDINGS[key]
    if (!def) continue
    const effect = buildingEffect(def, level)
    totals.foodPct += effect.foodPct ?? 0
    totals.taxPct += effect.taxPct ?? 0
    totals.popCapPct += effect.popCapPct ?? 0
    totals.storagePct += effect.storagePct ?? 0
    totals.materialPct += effect.materialPct ?? 0
    totals.detectFlat += effect.detectFlat ?? 0
    totals.defenseFlat += effect.defenseFlat ?? 0
    totals.defensePct += effect.defensePct ?? 0
    totals.cultPct += effect.cultPct ?? 0
    totals.stoneFlat += effect.stoneFlat ?? 0
    totals.loyaltyFlat += effect.loyaltyFlat ?? 0
    totals.loyaltyPerYear += effect.loyaltyPerYear ?? 0
    totals.upkeep += buildingUpkeep(def, level)
  }
  return totals
}

/* ------------------------------------------------------------------ */
/* 资源点                                                              */
/* ------------------------------------------------------------------ */

const SITE_STONE_BY_TIER = [0, 45, 120, 320, 850, 2100]

const SITE_TO_MATERIAL_KIND: Record<string, 'herb' | 'ore' | 'beast' | 'jade' | 'relic'> = {
  herb: 'herb',
  vein: 'ore',
  beast: 'beast',
  jade: 'jade',
  relic: 'relic',
}

/** 资源点对应的具名材料 ID，例如 herb + 3 → h3（九叶灵芝） */
export function siteMaterialId(site: Pick<ResourceSite, 'kind' | 'tier'>): MaterialId | null {
  const kind = SITE_TO_MATERIAL_KIND[site.kind]
  if (!kind) return null
  const id = kind.charAt(0) + site.tier
  return MATERIALS[id] ? id : null
}

export interface SiteYield {
  stone: number
  materialId: MaterialId | null
  materialTier: number
  /** 未受库房加成的基础份数 */
  materialAmount: number
}

export function siteYield(site: ResourceSite): SiteYield {
  if (site.kind === 'vein') {
    return {
      stone: SITE_STONE_BY_TIER[site.tier] ?? 0,
      materialId: siteMaterialId(site),
      materialTier: site.tier,
      materialAmount: 1,
    }
  }
  return {
    stone: 12 * site.tier,
    materialId: siteMaterialId(site),
    materialTier: site.tier,
    materialAmount: 1,
  }
}

/**
 * 资源点归属缓存：4 格内最近的自有城池。
 * 66 城 × 96 点的朴素算法每回合会被调用上万次，这里按「城池归属签名」缓存，
 * 城池易主时签名变化自动重算，不牺牲正确性。
 */
interface SiteOwnerCache {
  signature: string
  owners: Map<string, CityId | null>
}

const siteOwnerCache = new WeakMap<GameState, SiteOwnerCache>()

function cityOwnerSignature(state: GameState): string {
  let signature = ''
  for (const city of Object.values(state.cities)) signature += city.owner ?? '~'
  return signature
}

function siteOwnerMap(state: GameState): Map<string, CityId | null> {
  const signature = cityOwnerSignature(state)
  const cached = siteOwnerCache.get(state)
  if (cached && cached.signature === signature) return cached.owners
  const owners = new Map<string, CityId | null>()
  for (const site of Object.values(state.sites)) {
    let bestId: CityId | null = null
    let bestDistance = Number.POSITIVE_INFINITY
    for (const city of Object.values(state.cities)) {
      if (!city.owner) continue
      const distance = hexDistance(city.hex, site.hex)
      if (distance > 4) continue
      if (distance < bestDistance) {
        bestDistance = distance
        bestId = city.id
      }
    }
    owners.set(site.id, bestId)
  }
  siteOwnerCache.set(state, { signature, owners })
  return owners
}

/** 资源点归属：4 格内最近的自有城池；没有则无主 */
export function siteOwner(state: GameState, site: ResourceSite): CityId | null {
  return siteOwnerMap(state).get(site.id) ?? null
}

/* ------------------------------------------------------------------ */
/* 角色                                                                */
/* ------------------------------------------------------------------ */

export const EQUIP_SLOTS: EquipSlot[] = ['weapon', 'armor', 'accessory', 'talisman', 'artifact']

export interface EquippedItem {
  slot: EquipSlot
  item: Item
  name: string
  effect: ItemEffect
}

/** 修士从「永久加成 + 装备 + 限时增益」汇总出的修正 */
export interface CharacterBonuses {
  powerPct: number
  cultPct: number
  breakBonus: number
  lifespan: number
  /** v0.6：功法被动，单独列出便于界面拆分说明 */
  technique: TechniqueBonuses
  items: EquippedItem[]
  buffs: Character['buffs']
}

export function itemOf(state: GameState, itemId: string | null | undefined): Item | null {
  if (!itemId) return null
  return state.items[itemId] ?? null
}

export function itemRecipe(item: Item): RecipeDef | null {
  return recipeOf(item.recipeKey)
}

/** 库中物品的展示名（「上品·青锋剑」）；recipe 丢失时退化为 itemId */
export function itemDisplayName(item: Item): string {
  const recipe = itemRecipe(item)
  if (!recipe) return item.id
  return (['下品', '中品', '上品', '极品'][item.quality] ?? '下品') + '·' + recipe.name
}

export function itemEffectOf(item: Item): ItemEffect {
  const recipe = itemRecipe(item)
  if (!recipe) return {}
  return itemEffectAt(recipe, item.quality)
}

export function characterBonuses(state: GameState, character: Character): CharacterBonuses {
  const total: CharacterBonuses = {
    powerPct: character.bonus.powerPct,
    cultPct: character.bonus.cultPct,
    breakBonus: character.bonus.breakBonus,
    lifespan: character.bonus.lifespan,
    technique: techniqueBonuses(character),
    items: [],
    buffs: character.buffs.filter((buff) => buff.untilTurn > state.turn),
  }
  for (const slot of EQUIP_SLOTS) {
    const item = itemOf(state, character.equipment[slot])
    if (!item || item.factionId !== character.factionId) continue
    const effect = itemEffectOf(item)
    total.powerPct += effect.powerPct ?? 0
    total.cultPct += effect.cultPct ?? 0
    total.breakBonus += effect.breakBonus ?? 0
    total.lifespan += effect.lifespan ?? 0
    total.items.push({ slot, item, name: itemDisplayName(item), effect })
  }
  for (const buff of total.buffs) {
    total.powerPct += buff.powerPct
    total.cultPct += buff.cultPct
    total.breakBonus += buff.breakBonus
  }
  return total
}

/** 有效寿元上限（境界基础 + 丹药/装备，再乘难度/条件系数） */
export function charLifespan(state: GameState, character: Character): number {
  const bonuses = characterBonuses(state, character)
  const base = REALMS[character.realm].lifespan + bonuses.lifespan + bonuses.technique.lifespan
  return Math.max(1, Math.round(base * modeModifiers(state).lifespanMultiplier))
}

export function charPower(state: GameState, character: Character): number {
  const realm = REALMS[character.realm]
  const root = ROOTS[character.root]
  const traits = sumTraitEffects(character.traits)
  const bonuses = characterBonuses(state, character)
  const sect = sectBonuses(state, character.factionId)
  const injury = character.injuredUntilTurn > state.turn ? 0.5 : 1
  return Math.max(
    1,
    Math.round(
      realm.basePower *
        STAGE_POWER_MULT[character.stage] *
        (1 + (root.powerPct ?? 0)) *
        (1 + traits.powerPct + bonuses.powerPct + bonuses.technique.powerPct + sect.powerPct) *
        injury *
        factionPowerMultiplier(state, character.factionId),
    ),
  )
}

export function charCultivationBonus(state: GameState, character: Character): number {
  if (character.location.kind !== 'city') return 0
  const city = state.cities[character.location.cityId]
  if (!city) return 0
  return TERRAINS[city.terrain].cultPct + cityBuildingTotals(city).cultPct
}

export interface CultivationPreview {
  rate: number
  need: number
  exp: number
  progress: number
  sources: Array<{ label: string; pct: number }>
  injured: boolean
}

export function cultivationPreview(state: GameState, character: Character): CultivationPreview {
  const realm = REALMS[character.realm]
  const root = ROOTS[character.root]
  const comprehension = COMPREHENSIONS[character.comprehension]
  const traits = sumTraitEffects(character.traits)
  const cityBonus = charCultivationBonus(state, character)
  const bonuses = characterBonuses(state, character)
  const sect = sectBonuses(state, character.factionId)
  const sources: Array<{ label: string; pct: number }> = [
    { label: '灵根', pct: root.cultPct ?? 0 },
    { label: '悟性', pct: comprehension.cultPct ?? 0 },
    { label: '词条', pct: traits.cultPct },
    { label: '地脉/阵法', pct: cityBonus },
    { label: '法宝/丹药', pct: bonuses.cultPct },
    { label: '功法', pct: bonuses.technique.cultPct },
  ]
  if (sect.cultPct !== 0) sources.push({ label: '宗门权斗/国策', pct: sect.cultPct })
  const multiplier =
    1 + (root.cultPct ?? 0) + (comprehension.cultPct ?? 0) + traits.cultPct + cityBonus + bonuses.cultPct + bonuses.technique.cultPct + sect.cultPct
  const modeCult = factionCultMultiplier(state, character.factionId)
  const need = stageExpNeed(character.realm, character.stage)
  return {
    rate: Math.max(1, Math.round(realm.baseSpeed * multiplier * modeCult)),
    need,
    exp: Math.round(character.exp),
    progress: need > 0 ? Math.min(1, character.exp / need) : 1,
    sources,
    injured: character.injuredUntilTurn > state.turn,
  }
}

export interface BreakthroughFactor {
  label: string
  /** 百分点，例如 +6 表示 +6% */
  value: number
}

export interface BreakthroughPreview {
  blocked: string | null
  targetRealm: number
  targetStage: number
  targetLabel: string
  /** 原始成功率（0–1），已钳制 1%–95%，可能低于 20% */
  chance: number
  /** 成功率 ≥20%，回合结算时会自动尝试 */
  autoEligible: boolean
  /** 成功率 <20%，需要玩家手动点「一键突破」或档案里的突破 */
  manualOnly: boolean
  tribulation: boolean
  deathChance: number
  stoneCost: number
  materialTier: number
  materialCount: number
  materialHave: number
  lifespanCost: number
  factors: BreakthroughFactor[]
  canAfford: boolean
  noTarget: boolean
}

export function breakthroughPreview(state: GameState, character: Character): BreakthroughPreview {
  const faction = character.factionId ? state.factions[character.factionId] : null
  const targetRealm = character.stage < 2 ? character.realm : character.realm + 1
  const targetStage = character.stage < 2 ? character.stage + 1 : 0
  const noTarget = character.stage === 2 && character.realm >= 9
  const targetLabel = noTarget
    ? '已至渡劫圆满'
    : REALMS[targetRealm as 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9].name + STAGE_NAMES[targetStage]

  const tribulation = character.stage === 2 && !noTarget && isTribulation(targetRealm as 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9)
  const crossingRealm = character.stage === 2 && !noTarget
  const stoneCost = crossingRealm
    ? BREAKTHROUGH_STONE[targetRealm as 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9]
    : character.realm * 100
  const materialTier = crossingRealm ? BREAKTHROUGH_MATERIAL_TIER[targetRealm as 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9] : 0
  const materialCount = crossingRealm ? breakthroughMaterialCount(targetRealm as 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9) : 0
  const materialTotals = faction ? tierTotals(faction.resources.materials) : {}
  const materialHave = materialTier > 0 ? materialTotals[materialTier] ?? 0 : 0

  const traits = sumTraitEffects(character.traits)
  const root = ROOTS[character.root]
  const comprehension = COMPREHENSIONS[character.comprehension]
  const bonuses = characterBonuses(state, character)
  const guardian = findGuardian(state, character)

  const factors: BreakthroughFactor[] = [
    { label: '基础成功率', value: BREAKTHROUGH_BASE },
    { label: '境界压制', value: -BREAKTHROUGH_REALM_PENALTY * (targetRealm - 1) },
    { label: '灵根', value: root.breakBonus },
    { label: '悟性', value: (comprehension.breakPct ?? 0) * 100 },
    { label: '词条', value: traits.breakPct * 100 },
  ]
  if (guardian) factors.push({ label: '护法 · ' + guardian.name, value: 5 })
  if (bonuses.breakBonus !== 0) factors.push({ label: '法宝/丹药', value: bonuses.breakBonus })
  if (bonuses.technique.breakBonus !== 0) factors.push({ label: '功法', value: bonuses.technique.breakBonus })
  const policyBreak = character.factionId ? activeSectPolicy(state, character.factionId)?.effects.breakBonus ?? 0 : 0
  if (policyBreak !== 0) factors.push({ label: '国策', value: policyBreak })
  const modeBreak = character.factionId === state.playerId ? modeModifiers(state).breakthroughBonus : 0
  if (modeBreak !== 0) factors.push({ label: '难度/条件', value: modeBreak })

  const raw = factors.reduce((sum, factor) => sum + factor.value, 0)
  const chance = Math.min(0.95, Math.max(0.01, raw / 100))

  let blocked: string | null = null
  if (noTarget) blocked = '已至 v0.3 修行上限（渡劫圆满）'
  else if (character.location.kind !== 'city') blocked = '行军途中不可突破'
  else if (character.injuredUntilTurn > state.turn) blocked = '伤势未愈，无法引动天劫'
  else if (character.exp < stageExpNeed(character.realm, character.stage)) blocked = '修为尚未圆满'
  else if (faction && faction.resources.stone < stoneCost) blocked = '灵石不足'
  else if (materialCount > 0 && faction && materialHave < materialCount) blocked = '突破材料不足'

  return {
    blocked,
    targetRealm,
    targetStage,
    targetLabel,
    chance,
    autoEligible: !blocked && chance >= AUTO_BREAKTHROUGH_MIN_CHANCE,
    manualOnly: !blocked && chance < AUTO_BREAKTHROUGH_MIN_CHANCE,
    tribulation,
    deathChance: tribulation ? TRIBULATION_DEATH_CHANCE : 0,
    stoneCost,
    materialTier,
    materialCount,
    materialHave,
    lifespanCost: tribulation ? 20 : 0,
    factors,
    canAfford: !!faction && faction.resources.stone >= stoneCost && materialHave >= materialCount,
    noTarget,
  }
}

/** 护法：同城存在境界更高的修士 */
export function findGuardian(state: GameState, character: Character): Character | null {
  if (character.location.kind !== 'city') return null
  const inCity = charactersInCity(state, character.location.cityId)
  return inCity.find((other) => other.id !== character.id && other.realm > character.realm) ?? null
}

/* ------------------------------------------------------------------ */
/* 突破待办：自动 / 手动                                                */
/* ------------------------------------------------------------------ */

export interface BreakthroughReady {
  character: Character
  preview: BreakthroughPreview
}

export function breakthroughReadyList(state: GameState, factionId: FactionId): BreakthroughReady[] {
  const list: BreakthroughReady[] = []
  for (const character of Object.values(state.characters)) {
    if (character.factionId !== factionId) continue
    const preview = breakthroughPreview(state, character)
    if (preview.blocked) continue
    list.push({ character, preview })
  }
  return list.sort((a, b) => b.preview.chance - a.preview.chance)
}

/** 成功率 <20%，需要玩家手动点「一键突破」 */
export function manualBreakthroughList(state: GameState, factionId: FactionId): BreakthroughReady[] {
  return breakthroughReadyList(state, factionId).filter((entry) => entry.preview.manualOnly)
}

/** 本回合结算时会自动突破的弟子 */
export function autoBreakthroughList(state: GameState, factionId: FactionId): BreakthroughReady[] {
  return breakthroughReadyList(state, factionId).filter((entry) => entry.preview.autoEligible)
}

/* ------------------------------------------------------------------ */
/* 城池经济                                                            */
/* ------------------------------------------------------------------ */

export interface CityEconomy {
  popCap: number
  foodProduced: number
  foodConsumed: number
  foodNet: number
  tax: number
  stoneFlat: number
  siteStone: number
  charOutput: number
  upkeep: number
  netStone: number
  detectRate: number
  defense: number
  defensePct: number
  cultPct: number
  materialPct: number
  storageCap: number
}

export function cityEconomy(state: GameState, city: City): CityEconomy {
  const level = CITY_LEVELS[city.level]
  const totals = cityBuildingTotals(city)
  const terrain = TERRAINS[city.terrain]
  const incomeMult = factionIncomeMultiplier(state, city.owner)
  const popCap = level.popCap * (1 + totals.popCapPct)

  const foodProduced = city.population * 0.03 * (1 + terrain.foodPct + totals.foodPct) * incomeMult
  const foodConsumed = city.population * 0.025 + city.garrison.militia * 0.0025
  const foodNet = foodProduced - foodConsumed

  const loyaltyFactor = 0.5 + 0.5 * (city.loyalty / 100)
  const tax = Math.max(
    0,
    city.population * 0.1 * city.taxRate * (1 + totals.taxPct) * loyaltyFactor * incomeMult,
  )

  let siteStone = 0
  const owners = siteOwnerMap(state)
  for (const site of Object.values(state.sites)) {
    if (owners.get(site.id) === city.id) siteStone += siteYield(site).stone
  }
  siteStone += terrain.stoneFlat

  const garrison = charactersInCity(state, city.id)
  let charOutput = 0
  let upkeep = totals.upkeep + city.level * 20 + city.garrison.militia * 0.02
  for (const character of garrison) {
    charOutput += REALMS[character.realm].stonePerYear
    upkeep += REALMS[character.realm].upkeep + character.realm * 2
  }
  charOutput *= incomeMult
  siteStone *= incomeMult

  const detectRate = Math.max(0, city.population * 0.000004 + totals.detectFlat)
  const general = city.officials.general ? state.characters[city.officials.general] : null
  const generalBonus =
    general && general.location.kind === 'city' && general.location.cityId === city.id ? 0.1 * general.realm : 0

  return {
    popCap,
    foodProduced,
    foodConsumed,
    foodNet,
    tax,
    stoneFlat: totals.stoneFlat * incomeMult,
    siteStone,
    charOutput,
    upkeep,
    netStone: tax + totals.stoneFlat * incomeMult + siteStone + charOutput - upkeep,
    detectRate,
    defense: level.defense + totals.defenseFlat,
    defensePct: totals.defensePct + generalBonus + terrain.defensePct,
    cultPct: terrain.cultPct + totals.cultPct,
    materialPct: totals.materialPct,
    storageCap: popCap * 0.04 * (1 + totals.storagePct),
  }
}

export function cityDefensePower(state: GameState, city: City): number {
  const economy = cityEconomy(state, city)
  let power = city.garrison.militia / 100
  for (const character of charactersInCity(state, city.id)) power += charPower(state, character)
  const policyDefense = city.owner ? activeSectPolicy(state, city.owner)?.effects.defensePct ?? 0 : 0
  return Math.round(power * economy.defense * (1 + economy.defensePct + policyDefense))
}

/**
 * 距目标城池最近的己方城池。
 * 用于「点敌城 → 出征」：默认从最近的本方城池发兵，减少一次选择。
 */
export function nearestOwnCity(state: GameState, target: City): { city: City; distance: number } | null {
  let best: { city: City; distance: number } | null = null
  for (const city of Object.values(state.cities)) {
    if (city.owner !== state.playerId || city.id === target.id) continue
    const distance = hexDistance(city.hex, target.hex)
    if (!best || distance < best.distance) best = { city, distance }
  }
  return best
}

/* ------------------------------------------------------------------ */
/* 势力与胜利                                                          */
/* ------------------------------------------------------------------ */

export interface FactionSummary {
  cities: number
  characters: number
  power: number
  population: number
  income: number
  expense: number
  netStone: number
  netFood: number
}

export function factionSummary(state: GameState, factionId: FactionId): FactionSummary {
  let cities = 0
  let population = 0
  let income = 0
  let expense = 0
  let netFood = 0
  for (const city of Object.values(state.cities)) {
    if (city.owner !== factionId) continue
    cities += 1
    population += city.population
    const economy = cityEconomy(state, city)
    income += economy.tax + economy.stoneFlat + economy.siteStone + economy.charOutput
    expense += economy.upkeep
    netFood += economy.foodNet
  }
  let power = 0
  let characters = 0
  for (const character of Object.values(state.characters)) {
    if (character.factionId !== factionId) continue
    characters += 1
    power += charPower(state, character)
  }
  return {
    cities,
    characters,
    power,
    population,
    income: Math.round(income),
    expense: Math.round(expense),
    netStone: Math.round(income - expense),
    netFood: Math.round(netFood),
  }
}

export interface VictoryProgress {
  conquest: { current: number; total: number }
  /** 盟主共主：玩家为盟主、联盟控制全部城池、且玩家城池 ≥ 联盟一半 */
  hegemony: {
    current: number
    total: number
    leader: boolean
    playerShare: number
    enabled: boolean
  }
  /** v0.4：九仙降世与邪祭天开 */
  ritual: {
    immortalSeals: number
    immortalGoal: number
    blood: number
    bloodGoal: number
  }
  /** v0.5：白日飞升 */
  ascension: {
    active: boolean
    started: boolean
    charId: string | null
    charName: string
    remainingTurns: number
    complete: boolean
  }
  /** v0.5：万民归心（德化胜利） */
  mandate: {
    owned: number
    total: number
    share: number
    averageLoyalty: number
    minLoyalty: number
    reputation: number
    eligible: boolean
    goalShare: number
    goalAverage: number
    goalMin: number
    goalReputation: number
  }
}

export function victoryProgress(state: GameState): VictoryProgress {
  const all = Object.values(state.cities)
  const totalCities = all.length
  const ownCities = all.filter((city) => city.owner === state.playerId)
  const owned = ownCities.length
  const alliance = allianceOf(state, state.playerId)
  const members = alliance ? alliance.members : [state.playerId]
  const allianceCities = all.filter((city) => city.owner && members.includes(city.owner)).length
  const averageLoyalty =
    ownCities.length > 0 ? ownCities.reduce((sum, city) => sum + city.loyalty, 0) / ownCities.length : 0
  const minLoyalty = ownCities.length > 0 ? Math.min(...ownCities.map((city) => city.loyalty)) : 0
  const share = totalCities > 0 ? owned / totalCities : 0
  const ascension = state.ritual.ascension
  const ascensionChar = ascension?.charId ? state.characters[ascension.charId] : null
  const mandateEligible =
    share >= MANDATE_CITY_SHARE &&
    averageLoyalty >= MANDATE_AVG_LOYALTY &&
    (ownCities.length === 0 || minLoyalty >= MANDATE_MIN_CITY_LOYALTY) &&
    state.factions[state.playerId].resources.reputation >= MANDATE_REPUTATION
  return {
    conquest: { current: owned, total: totalCities },
    hegemony: {
      current: allianceCities,
      total: totalCities,
      leader: !!alliance && alliance.leaderId === state.playerId,
      playerShare: allianceCities > 0 ? owned / allianceCities : 0,
      enabled: modeModifiers(state).allianceVictory,
    },
    ritual: {
      immortalSeals: state.ritual.seals.length,
      immortalGoal: NINE_IMMORTALS_GOAL,
      blood: state.ritual.blood,
      bloodGoal: EVIL_SACRIFICE_GOAL,
    },
    ascension: {
      active: !!ascension && !!ascension.charId && !!ascensionChar,
      started: !!ascension && ascension.startedTurn > 0,
      charId: ascension?.charId ?? null,
      charName: ascensionChar?.name ?? '—',
      remainingTurns: ascension?.charId ? Math.max(0, ascension.completeTurn - state.turn) : 0,
      complete: !!ascension?.charId && state.turn >= ascension.completeTurn && !!ascensionChar,
    },
    mandate: {
      owned,
      total: totalCities,
      share,
      averageLoyalty,
      minLoyalty,
      reputation: state.factions[state.playerId].resources.reputation,
      eligible: mandateEligible,
      goalShare: MANDATE_CITY_SHARE,
      goalAverage: MANDATE_AVG_LOYALTY,
      goalMin: MANDATE_MIN_CITY_LOYALTY,
      goalReputation: MANDATE_REPUTATION,
    },
  }
}

/* ------------------------------------------------------------------ */
/* 建造与官职                                                          */
/* ------------------------------------------------------------------ */

export interface BuildOption {
  key: BuildingKey
  nextLevel: number
  maxLevel: number
  cost: number
  turns: number
  upkeep: number
  reason: string | null
}

export function buildOption(state: GameState, city: City, key: BuildingKey): BuildOption {
  const def = BUILDINGS[key]
  const current = city.buildings[key] ?? 0
  const maxLevel = buildingMaxLevel(def, city.level)
  const nextLevel = Math.min(current + 1, maxLevel)
  let reason: string | null = null
  if (current >= maxLevel) {
    reason =
      maxLevel < def.cost.length
        ? '需先扩建城池（当前上限 Lv.' + maxLevel + '）'
        : '已达最高等级'
  } else if (city.queue.length >= 2) reason = '建造队列已满'
  else if (current === 0 && usedSlots(city) >= CITY_LEVELS[city.level].slots) reason = '槽位已满'
  else if (city.owner && state.factions[city.owner] && state.factions[city.owner].resources.stone < def.cost[nextLevel - 1]) {
    reason = '灵石不足'
  }
  return {
    key,
    nextLevel,
    maxLevel,
    cost: def.cost[nextLevel - 1] ?? 0,
    turns: buildingTurns(def, nextLevel),
    upkeep: buildingUpkeep(def, nextLevel),
    reason,
  }
}

export function usedSlots(city: City): number {
  let used = 0
  for (const level of Object.values(city.buildings)) if (level && level > 0) used += 1
  for (const order of city.queue) if ((city.buildings[order.building] ?? 0) === 0) used += 1
  return used
}

/* ------------------------------------------------------------------ */
/* 城池扩建                                                            */
/* ------------------------------------------------------------------ */

export interface CityUpgradeOption {
  level: CityLevel
  nextLevel: CityLevel | null
  currentName: string
  nextName: string
  cost: number
  turns: number
  popRatio: number
  reason: string | null
}

/** 扩建条件：等级 <5、无在途工期、人口 ≥25% 上限、忠诚 ≥50、灵石足够 */
export function cityUpgradeOption(state: GameState, city: City): CityUpgradeOption {
  const level = CITY_LEVELS[city.level]
  const nextLevel = city.level < 5 ? ((city.level + 1) as CityLevel) : null
  const next = nextLevel ? CITY_LEVELS[nextLevel] : null
  const economy = cityEconomy(state, city)
  const popRatio = economy.popCap > 0 ? city.population / economy.popCap : 1
  const faction = city.owner ? state.factions[city.owner] : null
  const cost = level.upgradeCost
  let reason: string | null = null
  if (!nextLevel || !next) reason = '已是王城（最高等级）'
  else if (city.upgrade) reason = '扩建已在进行'
  else if (popRatio < 0.25) reason = '人口不足（需达上限 25%）'
  else if (city.loyalty < 50) reason = '忠诚不足（需 50）'
  else if (!faction) reason = '无主城池不可扩建'
  else if (faction.resources.stone < cost) reason = '灵石不足'
  return {
    level: city.level,
    nextLevel,
    currentName: level.name,
    nextName: next ? next.name : level.name,
    cost,
    turns: 3 + city.level,
    popRatio,
    reason,
  }
}

/* ------------------------------------------------------------------ */
/* 炼丹 / 炼器                                                          */
/* ------------------------------------------------------------------ */

export interface CraftOption {
  recipe: RecipeDef
  buildingKey: RecipeDef['building']
  buildingLevel: number
  missing: Array<{ tier: number; kind?: MaterialRequirement['kind']; need: number; have: number }>
  reason: string | null
}

export function craftOption(state: GameState, city: City, recipeKey: string): CraftOption | null {
  const recipe = recipeOf(recipeKey)
  if (!recipe) return null
  const buildingLevel = city.buildings[recipe.building] ?? 0
  const faction = city.owner ? state.factions[city.owner] : null
  const missing: CraftOption['missing'] = []
  if (faction) {
    for (const req of recipe.materials) {
      const have = countRequirement(faction.resources.materials, req)
      if (have < req.count) missing.push({ tier: req.tier, kind: req.kind, need: req.count, have })
    }
  }
  let reason: string | null = null
  if (!faction) reason = '不是你的城池'
  else if (buildingLevel < recipe.tier) {
    const buildingName =
      recipe.building === 'alchemy'
        ? '丹房'
        : recipe.building === 'forge'
          ? '器坊'
          : recipe.building === 'talisman'
            ? '符堂'
            : '藏经阁'
    reason = '需' + buildingName + ' Lv.' + recipe.tier
  } else if (faction.resources.stone < recipe.stone) reason = '灵石不足'
  else if (missing.length > 0) reason = '材料不足'
  return { recipe, buildingKey: recipe.building, buildingLevel, missing, reason }
}

/** 坊市等级：本势力所有城池中集市的最高等级；0 表示不可交易 */
export function marketLevel(state: GameState, factionId: FactionId): number {
  let level = 0
  for (const city of Object.values(state.cities)) {
    if (city.owner !== factionId) continue
    level = Math.max(level, city.buildings.market ?? 0)
  }
  return level
}

/* ------------------------------------------------------------------ */
/* 秘境                                                                */
/* ------------------------------------------------------------------ */

export interface DungeonPreview {
  dungeon: Dungeon
  /** 路径格数（不含起点） */
  distance: number
  /** 路径地形代价（移动点） */
  cost: number
  inRange: boolean
  cooldownRemaining: number
  difficulty: number
  reason: string | null
}

export function dungeonPreview(state: GameState, dungeon: Dungeon, city: City): DungeonPreview {
  const cooldownRemaining = Math.max(0, dungeon.cooldownUntilTurn - state.turn)
  const roughDistance = hexDistance(city.hex, dungeon.hex)
  // 任意一步的地形代价都 ≥1，因此直线距离超过上限时必定太远；先做 O(1) 剪枝
  if (roughDistance > DUNGEON_RANGE) {
    return {
      dungeon,
      distance: roughDistance,
      cost: Number.POSITIVE_INFINITY,
      inRange: false,
      cooldownRemaining,
      difficulty: dungeonDifficulty(dungeon.tier),
      reason: cooldownRemaining > 0 ? '秘境躁动，还需 ' + cooldownRemaining + ' 回合' : '太远（需路径代价 ≤' + DUNGEON_RANGE + '）',
    }
  }
  const path = findPath(city.hex, dungeon.hex)
  const distance = Math.max(0, path.path.length - 1)
  const cost = path.cost
  const inRange = path.reachable && cost <= DUNGEON_RANGE
  let reason: string | null = null
  if (!path.reachable) reason = '无路可达'
  else if (cooldownRemaining > 0) reason = '秘境躁动，还需 ' + cooldownRemaining + ' 回合'
  else if (!inRange) reason = '太远（需路径代价 ≤' + DUNGEON_RANGE + '）'
  return {
    dungeon,
    distance,
    cost,
    inRange,
    cooldownRemaining,
    difficulty: dungeonDifficulty(dungeon.tier),
    reason,
  }
}

export function dungeonPartyRange(): { max: number; cooldown: number } {
  return { max: DUNGEON_MAX_PARTY, cooldown: DUNGEON_COOLDOWN }
}

export function roleRequiredRealm(level: CityLevel, role: OfficialRole): number {
  if (role === 'sheriff') return Math.max(1, level - 2)
  return Math.max(1, level - 1)
}

export interface OfficialCandidate {
  id: string
  name: string
  realm: number
  realmLabel: string
  eligible: boolean
  reason: string | null
}

export function officialCandidates(state: GameState, city: City, role: OfficialRole): OfficialCandidate[] {
  const required = roleRequiredRealm(city.level, role)
  const current = city.officials[role]
  return charactersInCity(state, city.id)
    .sort((a, b) => b.realm - a.realm || b.stage - a.stage)
    .map((character) => {
      const heldRole = (Object.keys(city.officials) as OfficialRole[]).find(
        (key) => key !== role && city.officials[key] === character.id,
      )
      const eligible = character.realm >= required && !heldRole
      let reason: string | null = null
      if (character.realm < required) reason = '修为不足'
      else if (heldRole) reason = '已任他职'
      return {
        id: character.id,
        name: character.name,
        realm: character.realm,
        realmLabel: REALMS[character.realm].name + STAGE_NAMES[character.stage],
        eligible: eligible || character.id === current,
        reason: character.id === current ? null : reason,
      }
    })
}

/* ------------------------------------------------------------------ */
/* 军团                                                                */
/* ------------------------------------------------------------------ */

export function legionPower(state: GameState, legion: Legion): number {
  let power = legion.militia / 100
  for (const id of legion.charIds) {
    const character = state.characters[id]
    if (character) power += charPower(state, character)
  }
  return Math.round(power * legionSupplyPowerMod(state, legion))
}

export function legionChars(state: GameState, legion: Legion): Character[] {
  return legion.charIds.map((id) => state.characters[id]).filter((c): c is Character => !!c)
}

export function factionName(state: GameState, factionId: FactionId | null): string {
  if (!factionId) return '无主'
  return state.factions[factionId]?.name ?? '未知'
}

export function factionColor(state: GameState, factionId: FactionId | null): string {
  if (!factionId) return '#8b948c'
  return state.factions[factionId]?.color ?? '#8b948c'
}

/* ------------------------------------------------------------------ */
/* 材料仓库与坊市                                                      */
/* ------------------------------------------------------------------ */

export interface MaterialRow {
  id: MaterialId
  name: string
  tier: number
  kind: string
  amount: number
  value: number
  buyPrice: number
  sellPrice: number
  desc: string
  sources: string[]
  /** 本势力集市能否买到这一阶 */
  marketOpen: boolean
}

export function materialBuyPrice(state: GameState, materialId: MaterialId): number {
  const def = materialDef(materialId)
  if (!def) return 0
  return Math.round(def.value * modeModifiers(state).priceMultiplier)
}

export function materialSellPrice(state: GameState, materialId: MaterialId): number {
  const def = materialDef(materialId)
  if (!def) return 0
  return sellPriceOf(def, modeModifiers(state).priceMultiplier)
}

export function marketBuyCap(state: GameState, factionId: FactionId): number {
  return marketTierCap(marketLevel(state, factionId))
}

/** 仓库面板的完整行数据：全部 25 种材料 + 持有量 + 买卖价 */
export function materialRows(state: GameState, factionId: FactionId): MaterialRow[] {
  const faction = state.factions[factionId]
  const cap = marketBuyCap(state, factionId)
  const rows: MaterialRow[] = []
  for (const def of Object.values(MATERIALS)) {
    rows.push({
      id: def.id,
      name: def.name,
      tier: def.tier,
      kind: def.kind,
      amount: faction?.resources.materials[def.id] ?? 0,
      value: def.value,
      buyPrice: materialBuyPrice(state, def.id),
      sellPrice: materialSellPrice(state, def.id),
      desc: def.desc,
      sources: def.sources,
      marketOpen: def.tier <= cap,
    })
  }
  return rows.sort(
    (a, b) =>
      Number(b.amount > 0) - Number(a.amount > 0) ||
      b.tier - a.tier ||
      a.kind.localeCompare(b.kind) ||
      a.name.localeCompare(b.name),
  )
}

/* ------------------------------------------------------------------ */
/* 仓库（v0.5：材料 + 成品统一）                                        */
/* ------------------------------------------------------------------ */

export interface WarehouseItemRow {
  item: Item
  recipe: RecipeDef
  name: string
  effect: ItemEffect
  kind: RecipeDef['kind']
  quality: Item['quality']
  /** 装备在谁身上；未装备为 null */
  equippedBy: Character | null
  craftedTurn: number
}

export function warehouseItemRows(state: GameState, factionId: FactionId): WarehouseItemRow[] {
  const equippedBy = new Map<string, Character>()
  for (const character of Object.values(state.characters)) {
    if (character.factionId !== factionId) continue
    for (const slot of EQUIP_SLOTS) {
      const id = character.equipment[slot]
      if (id) equippedBy.set(id, character)
    }
  }
  const rows: WarehouseItemRow[] = []
  for (const item of Object.values(state.items)) {
    if (item.factionId !== factionId) continue
    const recipe = itemRecipe(item)
    if (!recipe) continue
    rows.push({
      item,
      recipe,
      name: itemDisplayName(item),
      effect: itemEffectOf(item),
      kind: recipe.kind,
      quality: item.quality,
      equippedBy: equippedBy.get(item.id) ?? null,
      craftedTurn: item.craftedTurn,
    })
  }
  return rows.sort(
    (a, b) =>
      a.kind.localeCompare(b.kind) ||
      b.quality - a.quality ||
      a.recipe.tier - b.recipe.tier ||
      a.name.localeCompare(b.name),
  )
}

export function warehouseItemCounts(state: GameState, factionId: FactionId): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const item of Object.values(state.items)) {
    if (item.factionId !== factionId) continue
    const recipe = itemRecipe(item)
    if (!recipe) continue
    counts[recipe.kind] = (counts[recipe.kind] ?? 0) + 1
  }
  return counts
}

export function inventoryTotal(state: GameState, factionId: FactionId): number {
  return Object.values(state.items).filter((item) => item.factionId === factionId).length
}

/* ------------------------------------------------------------------ */
/* 邪祭与飞升（v0.5 重做 / 新增）                                       */
/* ------------------------------------------------------------------ */

export interface SacrificeQuote {
  allowed: boolean
  reason: string | null
  bloodGain: number
  popCost: number
  loyaltyCost: number
  backlashChance: number
  altarLevel: number
  cityCooldown: number
  globalUsed: boolean
}

/** 血祭报价：面板展示与 sim 结算共用同一套公式 */
export function sacrificeQuote(state: GameState, city: City, factionId: FactionId = state.playerId): SacrificeQuote {
  const altarLevel = city.buildings.altar ?? 0
  const blood = state.ritual.blood
  const bloodGain = SACRIFICE_BLOOD + Math.max(0, altarLevel - 1) * 100
  const popCost = SACRIFICE_POP + Math.floor(blood / SACRIFICE_BLOOD) * SACRIFICE_POP_STEP
  const loyaltyCost = SACRIFICE_LOYALTY + Math.floor(blood / 3000)
  const backlashChance = Math.min(
    0.65,
    SACRIFICE_BACKLASH_BASE + blood / 30000 + (100 - city.loyalty) / 800,
  )
  const cityCooldown = Math.max(0, city.ritualCooldownUntilTurn - state.turn)
  const globalUsed = state.ritual.lastSacrificeTurn === state.turn
  let reason: string | null = null
  if (city.owner !== factionId) reason = '不是你的城池'
  else if (blood >= EVIL_SACRIFICE_GOAL) reason = '血值已满，等待回合结算'
  else if (altarLevel <= 0) reason = '需先建造血祭坛'
  else if (globalUsed) reason = '本回合已血祭，每回合只能一次'
  else if (cityCooldown > 0) reason = '此城血祭冷却中（还需 ' + cityCooldown + ' 回合）'
  else if (city.population < SACRIFICE_MIN_POP + popCost) {
    reason = '人口不足（献祭后至少保留 ' + SACRIFICE_MIN_POP + ' 人）'
  }
  return {
    allowed: !reason,
    reason,
    bloodGain,
    popCost,
    loyaltyCost,
    backlashChance,
    altarLevel,
    cityCooldown,
    globalUsed,
  }
}

export interface AscensionPreview {
  blocked: string | null
  active: boolean
  complete: boolean
  stoneCost: number
  materialTier: number
  materialCount: number
  materialHave: number
  reputation: number
  turns: number
  tribulationChance: number
}

export function ascensionPreview(state: GameState, character: Character): AscensionPreview {
  const faction = character.factionId ? state.factions[character.factionId] : null
  const materialTier = ASCENSION_MATERIAL_TIER
  const materialCount = ASCENSION_MATERIAL_COUNT
  const materialHave = faction ? tierTotals(faction.resources.materials)[materialTier] ?? 0 : 0
  const active = state.ritual.ascension.charId === character.id
  const complete = active && state.turn >= state.ritual.ascension.completeTurn
  let blocked: string | null = null
  if (character.realm < 9 || character.stage < 2) blocked = '需渡劫圆满'
  else if (character.location.kind !== 'city') blocked = '行军途中不可飞升'
  else if (character.exp < stageExpNeed(9, 2)) blocked = '修为尚未圆满'
  else if (state.ritual.ascension.charId) blocked = '已有同门正在飞升'
  else if (!faction) blocked = '没有宗门'
  else if (faction.resources.stone < ASCENSION_STONE) blocked = '灵石不足（需 ' + ASCENSION_STONE + '）'
  else if (materialHave < materialCount) blocked = '5 阶材料不足（需 ' + materialCount + ' 份）'
  else if (faction.resources.reputation < ASCENSION_REPUTATION) {
    blocked = '声望不足（需 ' + ASCENSION_REPUTATION + '）'
  }
  return {
    blocked,
    active,
    complete,
    stoneCost: ASCENSION_STONE,
    materialTier,
    materialCount,
    materialHave,
    reputation: faction?.resources.reputation ?? 0,
    turns: ASCENSION_TURNS,
    tribulationChance: ASCENSION_TRIBULATION_CHANCE,
  }
}

/* ------------------------------------------------------------------ */
/* 外交标签                                                            */
/* ------------------------------------------------------------------ */

export type FactionStance = 'alliance' | 'war' | 'friendly' | 'neutral' | 'hostile'

export function factionStance(state: GameState, factionId: FactionId): FactionStance {
  if (areAllied(state, state.playerId, factionId)) return 'alliance'
  if (diploPair(state, state.playerId, factionId).status === 'war') return 'war'
  const relation = relationOf(state, state.playerId, factionId)
  if (relation >= 30) return 'friendly'
  if (relation <= -30) return 'hostile'
  return 'neutral'
}

export function stanceName(stance: FactionStance): string {
  if (stance === 'alliance') return '盟友'
  if (stance === 'war') return '交战'
  if (stance === 'friendly') return '友好'
  if (stance === 'hostile') return '敌对'
  return '中立'
}

export function relationLabel(relation: number): string {
  if (relation >= 60) return '亲密'
  if (relation >= 30) return '友好'
  if (relation > -30) return '中立'
  if (relation > -60) return '冷淡'
  return '敌对'
}

export interface FactionOverviewRow {
  factionId: FactionId
  name: string
  color: string
  stance: FactionStance
  relation: number
  cities: number
  power: number
  alive: boolean
  isPlayer: boolean
}

/** 十二家势力的一览（含玩家），右栏「天下形势」与左栏「诸方势力」共用 */
export function factionOverviewRows(state: GameState): FactionOverviewRow[] {
  return Object.values(state.factions).map((faction) => {
    const isPlayer = faction.id === state.playerId
    return {
      factionId: faction.id,
      name: faction.name,
      color: faction.color,
      stance: isPlayer ? 'neutral' : factionStance(state, faction.id),
      relation: isPlayer ? 100 : relationOf(state, state.playerId, faction.id),
      cities: Object.values(state.cities).filter((city) => city.owner === faction.id).length,
      power: Object.values(state.characters)
        .filter((character) => character.factionId === faction.id)
        .reduce((sum, character) => sum + charPower(state, character), 0),
      alive: faction.alive,
      isPlayer,
    }
  })
}

/** 玩家以外的势力，按「盟友 → 交战 → 关系」排序 */
export function diplomacyRows(state: GameState): FactionOverviewRow[] {
  const order: Record<FactionStance, number> = { alliance: 0, war: 1, friendly: 2, neutral: 3, hostile: 4 }
  return factionOverviewRows(state)
    .filter((row) => !row.isPlayer)
    .sort((a, b) => order[a.stance] - order[b.stance] || b.relation - a.relation)
}
