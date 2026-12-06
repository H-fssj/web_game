/**
 * 每回合经济结算：产出、维护、人口、忠诚、灵根检测。
 * 产出公式全部来自 selectors.cityEconomy，这里只做「应用」与「封顶」。
 */
import type { City, Faction, GameState, MaterialStock } from '../types'
import { cityBuildingTotals, cityEconomy, sectBonuses, siteOwner, siteYield } from '../selectors'
import { charactersInCity, createRecruitCharacter, makeId, recruitCost } from '../state'
import { REALMS, STAGE_NAMES } from '../data/realms'
import { chance } from '../rng'
import { addLog } from './log'
import { evacuateCity, roleCharacter } from './characters'
import { tributeToLeader } from './diplomacy'

/** 兼容旧事件与新弟子的最低招揽价；实际价格由 recruitCost(境界, 小阶) 决定 */
export const OFFER_COST = recruitCost(1, 0)
export const MAX_OFFERS = 6
/** AI 势力修士上限，防止长局中 AI 无限招人拖慢结算 */
const MAX_AI_CHARS = 16
/** 单城驻军修士上限，避免一座城堆几十人 */
const MAX_CITY_CHARS = 6

export interface EconomyReport {
  factionId: string
  stoneDelta: number
  foodDelta: number
  materials: MaterialStock
  famine: boolean
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function loyaltyDelta(state: GameState, city: City): number {
  let delta = 0
  if (city.taxRate <= 0.1) delta += 2
  else if (city.taxRate >= 0.25) delta -= 3
  if (roleCharacter(state, city, 'sheriff')) delta += 3
  const garrisonCount = charactersInCity(state, city.id).length + city.garrison.militia / 500
  if (garrisonCount >= city.level * 2) delta += 2
  delta += cityBuildingTotals(city).loyaltyPerYear
  delta += sectBonuses(state, city.owner).loyaltyPerYear
  return delta
}

function settleTalent(state: GameState, faction: Faction, city: City): void {
  const economy = cityEconomy(state, city)
  city.detectProgress += economy.detectRate
  let guard = 0
  while (city.detectProgress >= 1 && guard < 4) {
    guard += 1
    if (faction.isPlayer) {
      if (state.offers.length >= MAX_OFFERS) break
      const character = createRecruitCharacter(state, city.id, null)
      state.offers.push({
        id: makeId(state, 'offer'),
        cityId: city.id,
        characterId: character.id,
        cost: recruitCost(character.realm, character.stage),
      })
      addLog(
        state,
        city.name + ' 测出一名灵根弟子「' + character.name + '」（' + REALMS[character.realm].name +
          STAGE_NAMES[character.stage] + '），可收入门下。',
        'good',
      )
    } else {
      const factionChars = Object.values(state.characters).filter((char) => char.factionId === faction.id).length
      if (factionChars >= MAX_AI_CHARS) break
      if (charactersInCity(state, city.id).length >= MAX_CITY_CHARS) break
      const character = createRecruitCharacter(state, city.id, faction.id)
      const cost = recruitCost(character.realm, character.stage)
      if (faction.resources.stone < cost) {
        // 招不起就撤掉这名候选，避免生成无主幽灵角色
        delete state.characters[character.id]
        break
      }
      faction.resources.stone -= cost
    }
    city.detectProgress -= 1
  }
}

function checkRebellion(state: GameState, city: City): void {
  if (!city.owner) return
  if (city.loyalty >= 30) return
  if (!chance(state, 0.05)) return
  const factionId = city.owner
  const factionName = state.factions[factionId]?.name ?? '某势力'
  addLog(state, city.name + ' 民怨沸腾，驱官自立，' + factionName + ' 失去该城。', 'bad')
  evacuateCity(state, city, factionId)
  city.owner = null
  city.loyalty = 30
  city.officials = { mayor: null, general: null, sheriff: null }
  city.queue = []
  city.upgrade = null
  city.garrison.militia = Math.max(50, Math.round(city.garrison.militia * 0.5))
}

export function settleEconomy(state: GameState): EconomyReport[] {
  const reports: EconomyReport[] = []

  for (const faction of Object.values(state.factions)) {
    if (!faction.alive) continue
    const owned = Object.values(state.cities).filter((city) => city.owner === faction.id)
    if (owned.length === 0) continue

    let stoneIncome = 0
    let stoneUpkeep = 0
    let foodNet = 0
    let foodCap = 0
    const materials: MaterialStock = {}

    for (const city of owned) {
      const economy = cityEconomy(state, city)
      stoneIncome += economy.tax + economy.stoneFlat + economy.siteStone + economy.charOutput
      stoneUpkeep += economy.upkeep
      foodNet += economy.foodNet
      foodCap += economy.storageCap

      for (const site of Object.values(state.sites)) {
        if (siteOwner(state, site) !== city.id) continue
        const yieldInfo = siteYield(site)
        if (!yieldInfo.materialId) continue
        const materialPct = cityBuildingTotals(city).materialPct
        const amount = Math.max(1, Math.round(yieldInfo.materialAmount * (1 + materialPct)))
        materials[yieldInfo.materialId] = (materials[yieldInfo.materialId] ?? 0) + amount
      }

      const hasFood = faction.resources.food > city.population * 0.02 || economy.foodNet > 0
      const growthRate = 0.02 * (hasFood ? 1 : 0.5)
      const growth = Math.min(economy.popCap - city.population, city.population * growthRate)
      if (growth > 0) city.population = Math.min(economy.popCap, city.population + growth)

      city.loyalty = clamp(city.loyalty + loyaltyDelta(state, city), 0, 100)
      settleTalent(state, faction, city)
      checkRebellion(state, city)
    }

    faction.resources.stone = Math.max(0, faction.resources.stone + stoneIncome - stoneUpkeep)
    for (const [materialId, amount] of Object.entries(materials)) {
      faction.resources.materials[materialId] = (faction.resources.materials[materialId] ?? 0) + amount
      state.stats.materialsGathered += amount
    }

    let newFood = faction.resources.food + foodNet
    let famine = false
    if (newFood < 0) {
      famine = true
      newFood = 0
      for (const city of owned) {
        city.population = Math.max(100, Math.round(city.population * 0.96))
        city.loyalty = clamp(city.loyalty - 8, 0, 100)
      }
      addLog(state, faction.name + ' 粮尽，城中饿殍遍野，人口与忠诚骤降。', 'bad')
    }
    faction.resources.food = clamp(newFood, 0, Math.max(foodCap, 1))

    reports.push({
      factionId: faction.id,
      stoneDelta: Math.round(stoneIncome - stoneUpkeep),
      foodDelta: Math.round(foodNet),
      materials,
      famine,
    })
  }

  // 盟主抽成：在各国收入结算之后统一转移，避免结算顺序影响结果
  tributeToLeader(state)

  return reports
}
