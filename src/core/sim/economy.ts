/**
 * 每回合经济结算：产出、维护、人口、忠诚、灵根检测。
 * 产出公式全部来自 selectors.cityEconomy，这里只做「应用」与「封顶」。
 */
import type { City, Faction, GameState, MaterialStock } from '../types'
import { cityBuildingTotals, cityEconomy, siteOwner, siteYield } from '../selectors'
import { charactersInCity, createCharacter, makeId } from '../state'
import { chance } from '../rng'
import { addLog } from './log'
import { evacuateCity, roleCharacter } from './characters'

export const OFFER_COST = 200
export const MAX_OFFERS = 6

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
      const character = createCharacter(state, { cityId: city.id, factionId: null })
      state.offers.push({
        id: makeId(state, 'offer'),
        cityId: city.id,
        characterId: character.id,
        cost: OFFER_COST,
      })
      addLog(state, city.name + ' 测出一名灵根弟子「' + character.name + '」，可收入门下。', 'good')
    } else {
      if (faction.resources.stone < OFFER_COST) break
      faction.resources.stone -= OFFER_COST
      createCharacter(state, { cityId: city.id, factionId: faction.id })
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
        if (yieldInfo.materialTier > 0) {
          materials[yieldInfo.materialTier] = (materials[yieldInfo.materialTier] ?? 0) + yieldInfo.materialAmount
        }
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
    for (const [tier, amount] of Object.entries(materials)) {
      const key = Number(tier)
      faction.resources.materials[key] = (faction.resources.materials[key] ?? 0) + amount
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

  return reports
}
