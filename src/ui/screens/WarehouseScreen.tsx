/** 材料仓库：按阶/类筛选、搜索、查看来源、坊市买卖 */
import { useMemo, useState } from 'react'
import { useGameStore } from '../../store/gameStore'
import type { GameState, MaterialKind } from '../../core/types'
import {
  materialRows,
  marketBuyCap,
  marketLevel,
  materialBuyPrice,
  materialSellPrice,
} from '../../core/selectors'
import { MATERIAL_KIND_NAMES, MATERIAL_KINDS, materialColor } from '../../core/data/materials'
import { fmtInt } from '../../core/format'
import { Empty, KV, Section, Tag } from '../components/Basics'
import { Btn, Sheet, TabBar } from '../components/Controls'

type KindFilter = 'all' | MaterialKind

export function WarehouseScreen() {
  const game = useGameStore((state) => state.game)
  const closeModal = useGameStore((state) => state.closeModal)
  const openModal = useGameStore((state) => state.openModal)
  const dispatchWithResult = useGameStore((state) => state.dispatchWithResult)
  const [kind, setKind] = useState<KindFilter>('all')
  const [tier, setTier] = useState<number>(0)
  const [search, setSearch] = useState('')
  const [note, setNote] = useState<string | null>(null)

  const faction = game.factions[game.playerId]
  const rows = materialRows(game, game.playerId)
  const totals = useMemo(() => {
    const result: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
    for (const row of rows) result[row.tier] = (result[row.tier] ?? 0) + row.amount
    return result
  }, [rows])
  const total = rows.reduce((sum, row) => sum + row.amount, 0)
  const market = marketLevel(game, game.playerId)
  const cap = marketBuyCap(game, game.playerId)
  const filtered = rows.filter((row) => {
    if (kind !== 'all' && row.kind !== kind) return false
    if (tier !== 0 && row.tier !== tier) return false
    if (search.trim() && !row.name.includes(search.trim()) && !row.desc.includes(search.trim())) return false
    return true
  })

  const act = (command: { kind: 'buyMaterial' | 'sellMaterial'; materialId: string; amount: number }) => {
    const result = dispatchWithResult(command)
    setNote(result.ok ? result.messages.join('；') : result.error)
  }

  const kindTabs: Array<{ key: KindFilter; label: string }> = [
    { key: 'all', label: '全部' },
    ...MATERIAL_KINDS.map((key) => ({ key, label: MATERIAL_KIND_NAMES[key] })),
  ]

  return (
    <Sheet
      title="材料仓库"
      subtitle={'共 ' + fmtInt(total) + ' 份 · 集市 Lv.' + market + (cap > 0 ? ' · 可买 ≤' + cap + ' 阶' : ' · 无集市')}
      onClose={closeModal}
      className="warehouse"
    >
      <div className="warehouse-body">
        <div className="warehouse-top">
          <div className="warehouse-stats">
            <KV k="灵石" v={fmtInt(faction.resources.stone)} />
            <KV k="材料总量" v={fmtInt(total)} />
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

        <div className="warehouse-tools">
          <TabBar tabs={kindTabs} active={kind} onChange={setKind} />
          <input
            className="warehouse-search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="搜索材料名 / 用途"
          />
          <Btn size="sm" tone="dim" onClick={() => openModal({ kind: 'craft', cityId: playerCapitalId(game) })}>
            去炼丹炼器
          </Btn>
        </div>

        <div className="warehouse-list">
          {filtered.map((row) => (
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
                <Btn
                  size="sm"
                  disabled={!row.marketOpen || faction.resources.stone < materialBuyPrice(game, row.id)}
                  title={!row.marketOpen ? '集市等级不足' : '买入 1 份'}
                  onClick={() => act({ kind: 'buyMaterial', materialId: row.id, amount: 1 })}
                >
                  买 1
                </Btn>
                <Btn
                  size="sm"
                  disabled={!row.marketOpen || faction.resources.stone < materialBuyPrice(game, row.id) * 5}
                  title={!row.marketOpen ? '集市等级不足' : '买入 5 份'}
                  onClick={() => act({ kind: 'buyMaterial', materialId: row.id, amount: 5 })}
                >
                  买 5
                </Btn>
                <Btn
                  size="sm"
                  tone="dim"
                  disabled={row.amount <= 0}
                  onClick={() => act({ kind: 'sellMaterial', materialId: row.id, amount: 1 })}
                >
                  卖 1
                </Btn>
                <Btn
                  size="sm"
                  tone="dim"
                  disabled={row.amount < 5}
                  onClick={() => act({ kind: 'sellMaterial', materialId: row.id, amount: 5 })}
                >
                  卖 5
                </Btn>
              </div>
            </div>
          ))}
          {filtered.length === 0 ? <Empty>没有符合条件的材料</Empty> : null}
        </div>

        {note ? <div className="craft-note">{note}</div> : null}

        <Section title="材料用途">
          <div className="warehouse-legend">
            <Tag tone="gold">灵草</Tag> 丹方主料，决定丹药阶数与品质上限
            <Tag tone="gold">矿石</Tag> 器坊主料，铸武器与护甲
            <Tag tone="gold">兽材</Tag> 护甲、疗伤丹与部分高阶丹药
            <Tag tone="gold">灵玉</Tag> 饰品、聚灵与破境类丹药
            <Tag tone="gold">遗物</Tag> 高阶配方与突破辅助，最稀有
          </div>
          <div style={{ marginTop: 8, fontSize: 10, color: 'var(--muted)', lineHeight: 1.8 }}>
            来源：资源点按类年产、秘境按主题掉落、随机事件、坊市买卖、库房建筑加成。
            配方按「阶 + 类」消耗，突破按阶消耗任意材料；出售价为买入价的 55%。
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

