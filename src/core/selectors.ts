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
  FactionId,
  GameState,
  Legion,
  OfficialRole,
  ResourceSite,
} from './types'
import { BUILDINGS, buildingEffect, buildingMaxLevel, buildingTurns, buildingUpkeep } from './data/buildings'
import { CITY_LEVELS } from './data/cityLevels'
import { REALMS, STAGE_NAMES, STAGE_POWER_MULT, stageExpNeed, BREAKTHROUGH_MATERIAL_COUNT, BREAKTHROUGH_MATERIAL_TIER, BREAKTHROUGH_STONE, TRIBULATION_TIER } from './data/realms'
import { COMPREHENSIONS, ROOTS, sumTraitEffects } from './data/attributes'
import { TERRAINS } from './data/terrain'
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
  return { stone: 10 * site.tier, materialTier: Math.min(site.tier, 4), materialAmount: 1 }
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

export function charPower(state: GameState, character: Character): number {
  const realm = REALMS[character.realm]
  const root = ROOTS[character.root]
  const traits = sumTraitEffects(character.traits)
  const injury = character.injuredUntilTurn > state.turn ? 0.5 : 1
  return Math.max(
    1,
    Math.round(realm.basePower * STAGE_POWER_MULT[character.stage] * (1 + (root.powerPct ?? 0)) * (1 + traits.powerPct) * injury),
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
  const sources: Array<{ label: string; pct: number }> = [
    { label: '灵根', pct: root.cultPct ?? 0 },
    { label: '悟性', pct: comprehension.cultPct ?? 0 },
    { label: '词条', pct: traits.cultPct },
    { label: '地脉/阵法', pct: cityBonus },
  ]
  const multiplier = 1 + (root.cultPct ?? 0) + (comprehension.cultPct ?? 0) + traits.cultPct + cityBonus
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
  chance: number
  tribulation: boolean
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
  const noTarget = character.stage === 2 && character.realm >= 4
  const targetLabel = noTarget ? '已至尽头' : REALMS[targetRealm as 1 | 2 | 3 | 4].name + ['初期', '中期', '后期'][targetStage]

  const tribulation = character.stage === 2 && targetRealm === TRIBULATION_TIER
  const crossingRealm = character.stage === 2 && !noTarget
  const stoneCost = crossingRealm && !noTarget ? BREAKTHROUGH_STONE[targetRealm as 1 | 2 | 3 | 4] : character.realm * 100
  const materialTier = crossingRealm && !noTarget ? BREAKTHROUGH_MATERIAL_TIER[targetRealm as 1 | 2 | 3 | 4] : 0
  const materialCount = materialTier > 0 ? BREAKTHROUGH_MATERIAL_COUNT : 0
  const materialHave = materialTier > 0 ? faction?.resources.materials[materialTier] ?? 0 : 0

  const traits = sumTraitEffects(character.traits)
  const root = ROOTS[character.root]
  const comprehension = COMPREHENSIONS[character.comprehension]

  const guardian = findGuardian(state, character)
  const factors: BreakthroughFactor[] = [
    { label: '基础成功率', value: 70 },
    { label: '境界压制', value: -2 * targetRealm },
    { label: '灵根', value: root.breakBonus },
    { label: '悟性', value: (comprehension.breakPct ?? 0) * 100 },
    { label: '词条', value: traits.breakPct * 100 },
  ]
  if (guardian) factors.push({ label: '护法 · ' + guardian.name, value: 5 })

  const raw = factors.reduce((sum, factor) => sum + factor.value, 0)
  const chance = Math.min(0.95, Math.max(0.2, raw / 100))

  let blocked: string | null = null
  if (noTarget) blocked = '已至 v0.1 修行上限（元婴后期）'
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
    tribulation,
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
