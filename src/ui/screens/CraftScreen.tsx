/** 丹房 / 器坊：选配方炼制、查看仓库、坊市补材料 */
import { useState } from 'react'
import { useGameStore } from '../../store/gameStore'
import type { ItemKind } from '../../core/types'
import { craftOption, itemDisplayName, itemEffectOf, marketLevel } from '../../core/selectors'
import {
  ITEM_KIND_NAMES,
  QUALITY_NAMES,
  RECIPES,
  describeEffect,
  describeRecipeMaterials,
  recipeOf,
} from '../../core/data/items'
import { materialIdsOf, materialName, tierTotals } from '../../core/data/materials'
import { TECHNIQUES } from '../../core/data/techniques'
import { fmtInt } from '../../core/format'
import { Empty, Section, Tag } from '../components/Basics'
import { Btn, Sheet, TabBar } from '../components/Controls'

const KIND_TABS: Array<{ key: ItemKind; label: string }> = [
  { key: 'pill', label: '丹药' },
  { key: 'weapon', label: '武器' },
  { key: 'armor', label: '护甲' },
  { key: 'accessory', label: '饰品' },
  { key: 'talisman', label: '符箓' },
  { key: 'artifact', label: '法宝' },
  { key: 'manual', label: '功法书' },
]

export function CraftScreen({ cityId, initialKind }: { cityId: string; initialKind?: ItemKind }) {
  const game = useGameStore((state) => state.game)
  const closeModal = useGameStore((state) => state.closeModal)
  const openModal = useGameStore((state) => state.openModal)
  const dispatchWithResult = useGameStore((state) => state.dispatchWithResult)
  const [kind, setKind] = useState<ItemKind>(initialKind ?? 'pill')
  const [note, setNote] = useState<string | null>(null)

  const city = game.cities[cityId]
  if (!city) return null
  const faction = city.owner ? game.factions[city.owner] : null
  const isOwn = city.owner === game.playerId
  const inventory = faction
    ? faction.inventory.map((id) => game.items[id]).filter((item): item is NonNullable<typeof item> => !!item)
    : []
  const recipes = RECIPES.filter((recipe) => recipe.kind === kind)
  const market = marketLevel(game, game.playerId)
  const materials = faction?.resources.materials ?? {}
  const materialTotals = tierTotals(materials)
  const materialTiers = [1, 2, 3, 4, 5]

  return (
    <Sheet
      title="丹房 · 器坊 · 符堂 · 藏经阁"
      subtitle={
        city.name +
        ' · 丹房 Lv.' + (city.buildings.alchemy ?? 0) +
        ' · 器坊 Lv.' + (city.buildings.forge ?? 0) +
        ' · 符堂 Lv.' + (city.buildings.talisman ?? 0) +
        ' · 藏经阁 Lv.' + (city.buildings.library ?? 0)
      }
      onClose={closeModal}
      className="craft"
    >
      <div className="craftbody">
        <div className="craft-main">
          <TabBar tabs={KIND_TABS} active={kind} onChange={setKind} />
          <div className="recipe-list">
            {recipes.map((recipe) => {
              const option = craftOption(game, city, recipe.key)
              const mats = describeRecipeMaterials(recipe)
              return (
                <div className={'recipe-row' + (option?.reason ? ' blocked' : '')} key={recipe.key}>
                  <div className="recipe-head">
                    <span className="nm">{recipe.name}</span>
                    <span className="kind">{ITEM_KIND_NAMES[recipe.kind]} · {recipe.tier} 阶配方</span>
                    <span className="tier">{QUALITY_NAMES[0]}起</span>
                  </div>
                  <div className="recipe-desc">
                    {recipe.desc}
                    {recipe.technique ? '（功法：' + (TECHNIQUES[recipe.technique]?.name ?? recipe.technique) + '）' : ''}
                  </div>
                  <div className="recipe-cost">
                    <span>灵石 {fmtInt(recipe.stone)}</span>
                    <span>{mats}</span>
                  </div>
                  <div className="recipe-foot">
                    <span className={'recipe-reason' + (option?.reason ? ' bad' : '')}>
                      {option?.reason ?? '可炼制'}
                    </span>
                    <Btn
                      size="sm"
                      tone="gold"
                      disabled={!isOwn || !!option?.reason}
                      title={option?.reason ?? ''}
                      onClick={() => {
                        const result = dispatchWithResult({ kind: 'craft', cityId, recipeKey: recipe.key })
                        setNote(result.ok ? result.messages.join('；') : result.error)
                      }}
                    >
                      炼制
                    </Btn>
                  </div>
                </div>
              )
            })}
            {recipes.length === 0 ? <Empty>暂无配方</Empty> : null}
          </div>
        </div>

        <div className="craft-side">
          <Section title="仓库成品" note={inventory.length + ' 件'}>
            {inventory.length === 0 ? <Empty>仓库空置</Empty> : null}
            {inventory.map((item) => {
              const recipe = recipeOf(item.recipeKey)
              return (
                <div className="inv-row" key={item.id}>
                  <div>
                    <div className="nm">{itemDisplayName(item)}</div>
                    <div className="eff">
                      {recipe ? ITEM_KIND_NAMES[recipe.kind] + ' · ' : ''}
                      {describeEffect(itemEffectOf(item))}
                    </div>
                  </div>
                  <Tag tone={item.quality >= 2 ? 'gold' : undefined}>{QUALITY_NAMES[item.quality]}</Tag>
                </div>
              )
            })}
            <div style={{ marginTop: 8, fontSize: 10, color: 'var(--muted)', lineHeight: 1.8 }}>
              在修士档案里可把法宝装备给弟子、把丹药指定给弟子服用。
            </div>
          </Section>

          <Section title="材料库存" note={market > 0 ? '集市 Lv.' + market : '无集市'}>
            {materialTiers.map((tier) => {
              const have = materialTotals[tier] ?? 0
              return (
                <div className="mat-row" key={tier}>
                  <span className="k">{tier} 阶材料</span>
                  <span className="v">×{fmtInt(have)}</span>
                  <span className="sub" style={{ fontSize: 10, color: 'var(--muted)' }}>
                    {materialIdsOf(tier)
                      .map((id) => materialName(id) + ' ' + (materials[id] ?? 0))
                      .join(' · ')}
                  </span>
                </div>
              )
            })}
            <div className="btnrow" style={{ padding: '8px 0 0' }}>
              <Btn size="sm" tone="dim" onClick={() => openModal({ kind: 'warehouse' })}>
                打开仓库（材料 / 成品 / 买卖）
              </Btn>
            </div>
            <div style={{ marginTop: 8, fontSize: 10, color: 'var(--muted)', lineHeight: 1.8 }}>
              丹药在丹房、装备与法宝在器坊、符箓在符堂、功法书在藏经阁抄录。
              配方按「阶 + 类」消耗：丹方多需灵草，器坊多需矿石 / 兽材 / 灵玉，符箓需兽血与遗物，高阶配方还要遗物。
              灵草 / 矿石 / 兽材 / 灵玉 / 遗物分别来自对应资源点、秘境与事件。
            </div>
          </Section>

          {note ? <div className="craft-note">{note}</div> : null}
        </div>
      </div>
    </Sheet>
  )
}
