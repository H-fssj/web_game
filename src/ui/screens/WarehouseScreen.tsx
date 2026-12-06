/** 仓库（v0.5）：材料、丹药、武器、护甲、宝物统一入库，并按注册表自动扩展品类 */
import { useMemo, useState } from 'react'
import { useGameStore } from '../../store/gameStore'
import type { Character, GameState, MaterialKind } from '../../core/types'
import {
  materialBuyPrice,
  materialRows,
  materialSellPrice,
  marketBuyCap,
  marketLevel,
  warehouseItemRows,
  warehouseItemCounts,
  inventoryTotal,
} from '../../core/selectors'
import { MATERIAL_KIND_NAMES, MATERIAL_KINDS, materialColor } from '../../core/data/materials'
import { ITEM_KIND_NAMES, describeEffect, recipeOf } from '../../core/data/items'
import { TECHNIQUES } from '../../core/data/techniques'
import { WAREHOUSE_CATEGORIES, type WarehouseCategoryKey } from '../../core/data/warehouse'
import { fmtInt } from '../../core/format'
import { Empty, KV, Section, Tag } from '../components/Basics'
import { Btn, Sheet, TabBar } from '../components/Controls'

type KindFilter = 'all' | MaterialKind

export function WarehouseScreen() {
  const game = useGameStore((state) => state.game)
  const closeModal = useGameStore((state) => state.closeModal)
  const openModal = useGameStore((state) => state.openModal)
  const dispatchWithResult = useGameStore((state) => state.dispatchWithResult)
  const [category, setCategory] = useState<WarehouseCategoryKey>('all')
  const [kind, setKind] = useState<KindFilter>('all')
  const [tier, setTier] = useState<number>(0)
  const [search, setSearch] = useState('')
  const [note, setNote] = useState<string | null>(null)
  const [targets, setTargets] = useState<Record<string, string>>({})

  const faction = game.factions[game.playerId]
  const rows = materialRows(game, game.playerId)
  const items = warehouseItemRows(game, game.playerId)
  const counts = warehouseItemCounts(game, game.playerId)
  const totalMaterials = rows.reduce((sum, row) => sum + row.amount, 0)
  const totalItems = inventoryTotal(game, game.playerId)
  const market = marketLevel(game, game.playerId)
  const cap = marketBuyCap(game, game.playerId)
  const totals = useMemo(() => {
    const result: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
    for (const row of rows) result[row.tier] = (result[row.tier] ?? 0) + row.amount
    return result
  }, [rows])
  const current = WAREHOUSE_CATEGORIES.find((entry) => entry.key === category) ?? WAREHOUSE_CATEGORIES[0]

  const filteredMaterials = rows.filter((row) => {
    if (kind !== 'all' && row.kind !== kind) return false
    if (tier !== 0 && row.tier !== tier) return false
    if (search.trim() && !row.name.includes(search.trim()) && !row.desc.includes(search.trim())) return false
    return true
  })
  const filteredItems = items.filter((row) => {
    if (current.kinds.length > 0 && !current.kinds.includes(row.kind)) return false
    if (search.trim() && !row.name.includes(search.trim()) && !row.recipe.desc.includes(search.trim())) return false
    return true
  })
  const candidates = Object.values(game.characters)
    .filter((character) => character.factionId === game.playerId && character.location.kind === 'city')
    .sort((a, b) => b.realm - a.realm || b.stage - a.stage)

  const act = (command: { kind: 'buyMaterial' | 'sellMaterial'; materialId: string; amount: number }) => {
    const result = dispatchWithResult(command)
    setNote(result.ok ? result.messages.join('；') : result.error)
  }

  const useItem = (itemId: string, character: Character) => {
    const item = game.items[itemId]
    const recipe = item ? recipeOf(item.recipeKey) : null
    if (!recipe) return
    const result = dispatchWithResult(
      recipe.kind === 'pill'
        ? { kind: 'usePill', charId: character.id, itemId }
        : recipe.kind === 'manual'
          ? { kind: 'learnTechnique', charId: character.id, itemId }
          : { kind: 'equip', charId: character.id, itemId },
    )
    setNote(result.ok ? result.messages.join('；') : result.error)
  }

  const buyTreasure = (treasureKind: 'talisman' | 'artifact' | 'manual') => {
    const cityId = playerCapitalId(game)
    if (!cityId) {
      setNote('本宗没有可用的城池')
      return
    }
    const result = dispatchWithResult({ kind: 'buyTreasure', cityId, treasureKind })
    setNote(result.ok ? result.messages.join('；') : result.error)
  }

  const kindTabs: Array<{ key: KindFilter; label: string }> = [
    { key: 'all', label: '全部' },
    ...MATERIAL_KINDS.map((key) => ({ key, label: MATERIAL_KIND_NAMES[key] })),
  ]
  const categoryTabs = WAREHOUSE_CATEGORIES.map((entry) => ({ key: entry.key, label: entry.label }))

  return (
    <Sheet
      title="仓库"
      subtitle={
        '材料 ' + fmtInt(totalMaterials) + ' 份 · 成品 ' + totalItems + ' 件 · 集市 ' +
        (market > 0 ? 'Lv.' + market + '（可买 ≤' + cap + ' 阶）' : '未建')
      }
      onClose={closeModal}
      className="warehouse"
    >
      <div className="warehouse-body">
        <div className="warehouse-top">
          <div className="warehouse-stats">
            <KV k="灵石" v={fmtInt(faction.resources.stone)} />
            <KV k="材料总量" v={fmtInt(totalMaterials)} />
            <KV k="成品总数" v={totalItems} />
            <KV k="坊市" v={market > 0 ? 'Lv.' + market + '（可买 ≤' + cap + ' 阶）' : '未建集市'} />
          </div>
          <div className="warehouse-tiers">
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                type="button"
                className={'tier-chip' + (tier === value ? ' on' : '')}
                onClick={() => setTier(tier === value ? 0 : value)}
              >
                {value} 阶 <b>{fmtInt(totals[value] ?? 0)}</b>
              </button>
            ))}
            <button type="button" className={'tier-chip' + (tier === 0 ? ' on' : '')} onClick={() => setTier(0)}>
              全部
            </button>
          </div>
        </div>

        <div className="warehouse-tools warehouse-cats">
          <TabBar tabs={categoryTabs} active={category} onChange={setCategory} />
          <input
            className="warehouse-search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={'搜索' + current.label}
          />
          <Btn size="sm" tone="dim" onClick={() => openModal({ kind: 'craft', cityId: playerCapitalId(game) })}>
            去炼丹炼器
          </Btn>
        </div>

        <div className="warehouse-treasure">
          <span className="label">坊市秘宝阁（需集市 Lv.2）</span>
          <Btn size="sm" tone="dim" onClick={() => buyTreasure('talisman')}>
            购符箓
          </Btn>
          <Btn size="sm" tone="dim" onClick={() => buyTreasure('artifact')}>
            购法宝
          </Btn>
          <Btn size="sm" tone="dim" onClick={() => buyTreasure('manual')}>
            购功法书
          </Btn>
          <span className="hint">随机获得 ≤ 集市等级的秘宝，价格随难度与商路浮动</span>
        </div>

        {category === 'all' ? (
          <div className="warehouse-overview">
            {WAREHOUSE_CATEGORIES.filter((entry) => entry.key !== 'all').map((entry) => {
              const count = entry.material ? totalMaterials : entry.kinds.reduce((sum, key) => sum + (counts[key] ?? 0), 0)
              return (
                <button
                  type="button"
                  key={entry.key}
                  className={'warehouse-cat-card' + (entry.enabled ? '' : ' off')}
                  onClick={() => setCategory(entry.key)}
                >
                  <span className="nm">{entry.label}</span>
                  <b>{fmtInt(count)}</b>
                  <span className="desc">{entry.enabled ? entry.desc : entry.future ?? '尚未开放'}</span>
                </button>
              )
            })}
            <div className="warehouse-cat-card wide">
              <span className="nm">材料分布</span>
              <span className="desc">
                {[5, 4, 3, 2, 1]
                  .map((value) => value + ' 阶 ' + fmtInt(totals[value] ?? 0))
                  .join(' / ')}
              </span>
            </div>
          </div>
        ) : null}

        {category === 'material' ? (
          <>
            <div className="warehouse-tools">
              <TabBar tabs={kindTabs} active={kind} onChange={setKind} />
            </div>
            <div className="warehouse-list">
              {filteredMaterials.map((row) => (
                <div className="mat-card" key={row.id}>
                  <div className="mat-card-head">
                    <span className="mat-dot" style={{ background: materialColor(row.id) }} />
                    <b>{row.name}</b>
                    <Tag tone={row.tier >= 4 ? 'gold' : undefined}>
                      {row.tier} 阶 · {MATERIAL_KIND_NAMES[row.kind as MaterialKind]}
                    </Tag>
                    <span className={'mat-count' + (row.amount > 0 ? ' has' : '')}>×{fmtInt(row.amount)}</span>
                  </div>
                  <div className="mat-card-desc">{row.desc}</div>
                  <div className="mat-card-meta">
                    <span>基准价 {fmtInt(row.value)}</span>
                    <span>来源：{row.sources.join(' / ')}</span>
                  </div>
                  <div className="mat-card-actions">
                    <span className="mat-price">买 {fmtInt(materialBuyPrice(game, row.id))} / 卖 {fmtInt(materialSellPrice(game, row.id))}</span>
                    <Btn size="sm" disabled={!row.marketOpen || faction.resources.stone < materialBuyPrice(game, row.id)} title={!row.marketOpen ? '集市等级不足' : '买入 1 份'} onClick={() => act({ kind: 'buyMaterial', materialId: row.id, amount: 1 })}>
                      买 1
                    </Btn>
                    <Btn size="sm" disabled={!row.marketOpen || faction.resources.stone < materialBuyPrice(game, row.id) * 5} title={!row.marketOpen ? '集市等级不足' : '买入 5 份'} onClick={() => act({ kind: 'buyMaterial', materialId: row.id, amount: 5 })}>
                      买 5
                    </Btn>
                    <Btn size="sm" tone="dim" disabled={row.amount <= 0} onClick={() => act({ kind: 'sellMaterial', materialId: row.id, amount: 1 })}>
                      卖 1
                    </Btn>
                    <Btn size="sm" tone="dim" disabled={row.amount < 5} onClick={() => act({ kind: 'sellMaterial', materialId: row.id, amount: 5 })}>
                      卖 5
                    </Btn>
                  </div>
                </div>
              ))}
              {filteredMaterials.length === 0 ? <Empty>没有符合条件的材料</Empty> : null}
            </div>
          </>
        ) : null}

        {category !== 'all' && category !== 'material' && current.enabled ? (
          <div className="warehouse-list">
            {filteredItems.map((row) => {
              const selected = targets[row.item.id] ?? ''
              const equipped = row.equippedBy
              return (
                <div className="item-card" key={row.item.id}>
                  <div className="item-card-head">
                    <span className="mat-dot" style={{ background: row.quality >= 2 ? 'var(--gold)' : '#8a948d' }} />
                    <b>{row.name}</b>
                    <Tag tone={row.quality >= 2 ? 'gold' : undefined}>
                      {ITEM_KIND_NAMES[row.kind] ?? row.kind} · {row.recipe.tier} 阶
                    </Tag>
                    {equipped ? <Tag tone="gold">已装备 · {equipped.name}</Tag> : <Tag>仓库中</Tag>}
                  </div>
                  <div className="item-card-desc">
                    {row.kind === 'manual' && row.recipe.technique
                      ? '功法：' + (TECHNIQUES[row.recipe.technique]?.name ?? row.recipe.technique) + ' · ' + (TECHNIQUES[row.recipe.technique]?.desc ?? '')
                      : describeEffect(row.effect)}
                  </div>
                  <div className="mat-card-meta">
                    <span>{row.recipe.name}</span>
                    <span>炼制于第 {row.craftedTurn} 回合</span>
                  </div>
                  {!equipped ? (
                    <div className="item-card-actions">
                      <select
                        value={selected}
                        onChange={(event) => setTargets({ ...targets, [row.item.id]: event.target.value })}
                      >
                        <option value="">选择本宗修士</option>
                        {candidates.map((character) => (
                          <option key={character.id} value={character.id}>
                            {character.name} · {character.realm} 境
                          </option>
                        ))}
                      </select>
                      <Btn
                        size="sm"
                        tone="gold"
                        disabled={!selected}
                        onClick={() => {
                          const character = game.characters[selected]
                          if (character) useItem(row.item.id, character)
                        }}
                      >
                        {row.kind === 'pill' ? '服用' : row.kind === 'manual' ? '研习' : '装备'}
                      </Btn>
                    </div>
                  ) : (
                    <div className="item-card-actions">
                      <Btn size="sm" tone="dim" onClick={() => openModal({ kind: 'character', charId: equipped.id })}>
                        查看 {equipped.name}
                      </Btn>
                    </div>
                  )}
                </div>
              )
            })}
            {filteredItems.length === 0 ? <Empty>这一类还没有成品，去丹房 / 器坊炼制或闯秘境</Empty> : null}
          </div>
        ) : null}

        {note ? <div className="craft-note">{note}</div> : null}

        <Section title="仓库说明">
          <div className="warehouse-legend">
            <Tag tone="gold">材料</Tag> 灵草 / 矿石 / 兽材 / 灵玉 / 遗物，按阶与类用于炼丹、炼器与突破
            <Tag tone="gold">丹药</Tag> 疗伤、增修、破境、延寿，服用后永久或限时生效
            <Tag tone="gold">装备</Tag> 武器 / 护甲 / 饰品 / 符箓 / 法宝各一件，装备后从仓库移入修士档案
            <Tag tone="gold">功法书</Tag> 交给弟子研习即可习得功法，占用功法槽位
          </div>
          <div style={{ marginTop: 8, fontSize: 10, color: 'var(--muted)', lineHeight: 1.8 }}>
            成品只存「配方 + 品质」，数值由当前配方表实时展开；改平衡后老档自动生效。
            符箓由符堂绘制，法宝由器坊炼制，功法书由藏经阁抄录；秘境与坊市秘宝阁也能直接获得。
          </div>
        </Section>
      </div>
    </Sheet>
  )
}

function playerCapitalId(game: GameState): string {
  return (
    Object.values(game.cities).find((city) => city.owner === game.playerId && city.isCapital)?.id ??
    Object.values(game.cities).find((city) => city.owner === game.playerId)?.id ??
    ''
  )
}
