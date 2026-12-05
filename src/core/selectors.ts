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
import { charactersInCity } from './state'
import { hexDistance } from './hex'

/* ------------------------------------------------------------------ */
/* 建筑汇总                                                            */
/* ------------------------------------------------------------------ */

export interface BuildingTotals {
  foodPct: number
  taxPct: number
  popCapPct: number
  storagePct: number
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

const SITE_STONE_BY_TIER = [0, 30, 90, 270, 810, 2430]

export interface SiteYield {
  stone: number
  materialTier: number
  materialAmount: number
}

export function siteYield(site: ResourceSite): SiteYield {
  if (site.kind === 'vein') {
    return { stone: SITE_STONE_BY_TIER[site.tier] ?? 0, materialTier: 0, materialAmount: 0 }
  }
  return { stone: 10 * site.tier, materialTier: Math.min(site.tier, 5), materialAmount: 1 }
}

/** 资源点归属：3 格内最近的自有城池；没有则无主 */
export function siteOwner(state: GameState, site: ResourceSite): CityId | null {
  let bestId: CityId | null = null
  let bestDistance = Number.POSITIVE_INFINITY
  for (const city of Object.values(state.cities)) {
    if (!city.owner) continue
    const distance = hexDistance(city.hex, site.hex)
    if (distance > 3) continue
    if (distance < bestDistance) {
      bestDistance = distance
      bestId = city.id
    }
  }
  return bestId
}

/* ------------------------------------------------------------------ */
/* 角色                                                                */
/* ------------------------------------------------------------------ */

export const EQUIP_SLOTS: EquipSlot[] = ['weapon', 'armor', 'accessory']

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

/** 有效寿元上限（境界基础 + 丹药/装备） */
export function charLifespan(state: GameState, character: Character): number {
  return REALMS[character.realm].lifespan + characterBonuses(state, character).lifespan
}

export function charPower(state: GameState, character: Character): number {
  const realm = REALMS[character.realm]
  const root = ROOTS[character.root]
  const traits = sumTraitEffects(character.traits)
  const bonuses = characterBonuses(state, character)
  const injury = character.injuredUntilTurn > state.turn ? 0.5 : 1
  return Math.max(
    1,
    Math.round(
      realm.basePower *
        STAGE_POWER_MULT[character.stage] *
        (1 + (root.powerPct ?? 0)) *
        (1 + traits.powerPct + bonuses.powerPct) *
        injury,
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
  const sources: Array<{ label: string; pct: number }> = [
    { label: '灵根', pct: root.cultPct ?? 0 },
    { label: '悟性', pct: comprehension.cultPct ?? 0 },
    { label: '词条', pct: traits.cultPct },
    { label: '地脉/阵法', pct: cityBonus },
    { label: '法宝/丹药', pct: bonuses.cultPct },
  ]
  const multiplier = 1 + (root.cultPct ?? 0) + (comprehension.cultPct ?? 0) + traits.cultPct + cityBonus + bonuses.cultPct
  const need = stageExpNeed(character.realm, character.stage)
  return {
    rate: Math.max(1, Math.round(realm.baseSpeed * multiplier)),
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
  const materialHave = materialTier > 0 ? faction?.resources.materials[materialTier] ?? 0 : 0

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

  const raw = factors.reduce((sum, factor) => sum + factor.value, 0)
  const chance = Math.min(0.95, Math.max(0.01, raw / 100))

  let blocked: string | null = null
  if (noTarget) blocked = '已至 v0.2 修行上限（渡劫圆满）'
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
  storageCap: number
}

export function cityEconomy(state: GameState, city: City): CityEconomy {
  const level = CITY_LEVELS[city.level]
  const totals = cityBuildingTotals(city)
  const terrain = TERRAINS[city.terrain]
  const popCap = level.popCap * (1 + totals.popCapPct)

  const foodProduced = city.population * 0.03 * (1 + terrain.foodPct + totals.foodPct)
  const foodConsumed = city.population * 0.025 + city.garrison.militia * 0.0025
  const foodNet = foodProduced - foodConsumed

  const loyaltyFactor = 0.5 + 0.5 * (city.loyalty / 100)
  const tax = Math.max(0, city.population * 0.1 * city.taxRate * (1 + totals.taxPct) * loyaltyFactor)

  let siteStone = 0
  for (const site of Object.values(state.sites)) {
    if (siteOwner(state, site) === city.id) siteStone += siteYield(site).stone
  }

  const garrison = charactersInCity(state, city.id)
  let charOutput = 0
  let upkeep = totals.upkeep + city.level * 20 + city.garrison.militia * 0.02
  for (const character of garrison) {
    charOutput += REALMS[character.realm].stonePerYear
    upkeep += REALMS[character.realm].upkeep + character.realm * 2
  }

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
    stoneFlat: totals.stoneFlat,
    siteStone,
    charOutput,
    upkeep,
    netStone: tax + totals.stoneFlat + siteStone + charOutput - upkeep,
    detectRate,
    defense: level.defense + totals.defenseFlat,
    defensePct: totals.defensePct + generalBonus,
    cultPct: terrain.cultPct + totals.cultPct,
    storageCap: popCap * 0.04 * (1 + totals.storagePct),
  }
}

export function cityDefensePower(state: GameState, city: City): number {
  const economy = cityEconomy(state, city)
  let power = city.garrison.militia / 100
  for (const character of charactersInCity(state, city.id)) power += charPower(state, character)
  return Math.round(power * economy.defense * (1 + economy.defensePct))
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
  nine: { current: number; target: number }
  demonic: { current: number; target: number }
}

export function victoryProgress(state: GameState): VictoryProgress {
  const totalCities = Object.keys(state.cities).length
  const owned = Object.values(state.cities).filter((city) => city.owner === state.playerId).length
  return {
    conquest: { current: owned, total: totalCities },
    nine: { current: 0, target: 9 },
    demonic: { current: 0, target: 3 },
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
  const maxLevel = buildingMaxLevel(def)
  const nextLevel = Math.min(current + 1, maxLevel)
  let reason: string | null = null
  if (current >= maxLevel) reason = '已达最高等级'
  else if (city.queue.length >= 2) reason = '建造队列已满'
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
  buildingKey: 'alchemy' | 'forge'
  buildingLevel: number
  missing: Array<{ tier: number; need: number; have: number }>
  reason: string | null
}

export function craftOption(state: GameState, city: City, recipeKey: string): CraftOption | null {
  const recipe = recipeOf(recipeKey)
  if (!recipe) return null
  const buildingLevel = city.buildings[recipe.building] ?? 0
  const faction = city.owner ? state.factions[city.owner] : null
  const missing: Array<{ tier: number; need: number; have: number }> = []
  for (const [tier, need] of Object.entries(recipe.materials)) {
    const key = Number(tier)
    const have = faction?.resources.materials[key] ?? 0
    if (have < need) missing.push({ tier: key, need, have })
  }
  let reason: string | null = null
  if (!faction) reason = '不是你的城池'
  else if (buildingLevel < recipe.tier) {
    reason = '需' + (recipe.building === 'alchemy' ? '丹房' : '器坊') + ' Lv.' + recipe.tier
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
  distance: number
  inRange: boolean
  cooldownRemaining: number
  difficulty: number
  reason: string | null
}

export function dungeonPreview(state: GameState, dungeon: Dungeon, city: City): DungeonPreview {
  const distance = hexDistance(city.hex, dungeon.hex)
  const inRange = distance <= DUNGEON_RANGE
  const cooldownRemaining = Math.max(0, dungeon.cooldownUntilTurn - state.turn)
  let reason: string | null = null
  if (cooldownRemaining > 0) reason = '秘境躁动，还需 ' + cooldownRemaining + ' 回合'
  else if (!inRange) reason = '太远（需 ' + DUNGEON_RANGE + ' 格内）'
  return {
    dungeon,
    distance,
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
  return Math.round(power)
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
