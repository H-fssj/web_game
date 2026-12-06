/** 左栏：势力概览、胜利进度、突破待办、待决事务、秘境、诸方势力、宗门状态 */
import { useGameStore } from '../../store/gameStore'
import {
  autoBreakthroughList,
  diplomacyRows,
  dungeonPreview,
  factionSummary,
  manualBreakthroughList,
  stanceName,
  victoryProgress,
} from '../../core/selectors'
import { REALMS, realmLabel } from '../../core/data/realms'
import { tierTotals } from '../../core/data/materials'
import { allianceOf } from '../../core/diplomacy'
import { fogStats } from '../../core/fog'
import { fmtInt, fmtSigned } from '../../core/format'
import { Bar, Empty, KV, ListRow, Section } from '../components/Basics'
import { Btn } from '../components/Controls'

export function LeftPanel() {
  const game = useGameStore((state) => state.game)
  const openModal = useGameStore((state) => state.openModal)
  const selectCity = useGameStore((state) => state.selectCity)
  const dispatch = useGameStore((state) => state.dispatch)

  const playerId = game.playerId
  const summary = factionSummary(game, playerId)
  const victory = victoryProgress(game)
  const fog = fogStats(game)
  const alliance = allianceOf(game, playerId)
  const playerMaterials = game.factions[playerId].resources.materials
  const materialTotals = tierTotals(playerMaterials)
  const totalMaterials = Object.values(playerMaterials).reduce((sum, amount) => sum + amount, 0)
  const ownedCities = Object.values(game.cities).filter((city) => city.owner === playerId)
  const buildOrders = ownedCities.flatMap((city) =>
    city.queue.map((order) => ({ city, order })),
  )
  const legions = Object.values(game.legions).filter((legion) => legion.factionId === playerId)
  const todoCount = game.offers.length + buildOrders.length + legions.length

  const manual = manualBreakthroughList(game, playerId)
  const auto = autoBreakthroughList(game, playerId)
  const autoCount = game.autoBreakthrough ? auto.length : 0
  const upgrades = ownedCities.filter((city) => city.upgrade)

  const neutralCities = Object.values(game.cities).filter((city) => !city.owner).length
  const capital = ownedCities.find((city) => city.isCapital) ?? ownedCities[0] ?? null
  const characters = Object.values(game.characters).filter((character) => character.factionId === playerId)
  const strongest = [...characters].sort((a, b) => b.realm - a.realm || b.stage - a.stage)[0] ?? null
  const avgLoyalty = characters.length
    ? Math.round(characters.reduce((sum, character) => sum + character.loyalty, 0) / characters.length)
    : 0
  const dungeons = capital
    ? Object.values(game.dungeons)
        .map((dungeon) => dungeonPreview(game, dungeon, capital))
        .sort((a, b) => a.distance - b.distance)
        .slice(0, 3)
    : []

  return (
    <aside className="left panel scroll">
      <Section title="势力概览" note={'第 ' + game.turn + ' 回合'}>
        <KV k="城池" v={summary.cities + ' / ' + victory.conquest.total} />
        <KV k="修士" v={summary.characters} />
        <KV k="总战力" v={fmtInt(summary.power)} />
        <KV k="灵石 / 年" v={fmtSigned(summary.netStone)} tone={summary.netStone >= 0 ? 'up' : 'down'} />
        <KV k="粮食 / 年" v={fmtSigned(summary.netFood)} tone={summary.netFood >= 0 ? 'up' : 'down'} />
        <KV k="迷雾探明" v={fog.explored + ' / ' + fog.total} />
      </Section>

      <Section title="胜利进度">
        <KV k="盟主共主" v={victory.hegemony.current + ' / ' + victory.hegemony.total} tone={victory.hegemony.leader ? 'gold' : undefined} />
        <Bar value={victory.hegemony.current / Math.max(1, victory.hegemony.total)} tone="gold" />
        <div style={{ fontSize: 10, color: 'var(--muted)', lineHeight: 1.6, marginBottom: 6 }}>
          {victory.hegemony.enabled
            ? victory.hegemony.leader
              ? '你为盟主：联盟控制六域且你占其中一半以上即胜利'
              : '需先当选盟主，联盟控制六域'
            : '「铁血征服」已关闭联盟胜利线'}
        </div>
        <KV k="统一征服" v={victory.conquest.current + ' / ' + victory.conquest.total} />
        <Bar value={victory.conquest.current / Math.max(1, victory.conquest.total)} />
        <div className="ritual-line">
          <KV
            k="九仙仙缘"
            v={victory.ritual.immortalSeals + ' / ' + victory.ritual.immortalGoal}
            tone={victory.ritual.immortalSeals > 0 ? 'gold' : undefined}
          />
          <Bar value={victory.ritual.immortalSeals / victory.ritual.immortalGoal} tone="gold" />
          <div className="ritual-note">首次通关不同秘境各得 1 道仙缘；集齐 9 道即九仙降世。</div>
        </div>
        <div className="ritual-line">
          <KV
            k="邪祭血值"
            v={fmtInt(victory.ritual.blood) + ' / ' + fmtInt(victory.ritual.bloodGoal)}
            tone={victory.ritual.blood > 0 ? 'down' : undefined}
          />
          <Bar value={victory.ritual.blood / victory.ritual.bloodGoal} tone="red" />
          <div className="ritual-note">在城池面板以人口献祭；九千血值即邪祭天开。</div>
        </div>
      </Section>

      <Section title="外交来使" note={game.diplomacyOffers.length + ' 封'}>
        {game.diplomacyOffers.length === 0 ? <Empty>暂无来使</Empty> : null}
        {game.diplomacyOffers.slice(0, 3).map((offer) => (
          <div className="diplo-mini" key={offer.id}>
            <div className="diplo-mini-head">
              <b>{game.factions[offer.fromFactionId]?.name ?? '来使'}</b>
              <span>{offer.kind === 'alliance' ? '结盟' : '停战'}</span>
            </div>
            <div className="diplo-mini-note">{offer.note}</div>
            <div className="btnrow">
              <Btn size="sm" tone="gold" onClick={() => dispatch({ kind: 'acceptDiploOffer', offerId: offer.id })}>
                接受
              </Btn>
              <Btn size="sm" tone="dim" onClick={() => dispatch({ kind: 'rejectDiploOffer', offerId: offer.id })}>
                拒绝
              </Btn>
            </div>
          </div>
        ))}
      </Section>

      <Section title="待决事务" note={todoCount}>
        {todoCount === 0 ? <Empty>暂无待决事务</Empty> : null}
        {game.offers.slice(0, 3).map((offer) => {
          const character = game.characters[offer.characterId]
          const city = game.cities[offer.cityId]
          if (!character || !city) return null
          return (
            <ListRow
              key={offer.id}
              dot="g"
              title={city.name + ' · 弟子「' + character.name + '」'}
              sub={REALMS[character.realm].name + ' · ' + offer.cost + ' 灵石可招揽'}
              onClick={() => openModal({ kind: 'city', cityId: city.id })}
            />
          )
        })}
        {buildOrders.slice(0, 2).map(({ city, order }) => (
          <ListRow
            key={city.id + order.building}
            title={city.name + ' · 营建中'}
            sub={'剩余 ' + order.remainingTurns + ' 回合'}
            onClick={() => openModal({ kind: 'city', cityId: city.id })}
          />
        ))}
        {legions.map((legion) => (
          <ListRow
            key={legion.id}
            dot="r"
            title={'军团 → ' + (game.cities[legion.targetCityId]?.name ?? '')}
            sub={(legion.arriveTurn <= game.turn ? '即将抵达' : legion.arriveTurn - game.turn + ' 回合后抵达')}
            onClick={() => selectCity(legion.fromCityId)}
          />
        ))}
        {upgrades.slice(0, 2).map((city) => (
          <ListRow
            key={'up-' + city.id}
            title={city.name + ' · 扩建中'}
            sub={'剩余 ' + (city.upgrade?.remainingTurns ?? 0) + ' 回合'}
            onClick={() => openModal({ kind: 'city', cityId: city.id })}
          />
        ))}
      </Section>

      <Section title="突破待办" note={manual.length + autoCount + ' 人'}>
        <KV k="自动突破" v={game.autoBreakthrough ? '开启 · ≥20%' : '已关闭'} tone={game.autoBreakthrough ? 'up' : 'down'} />
        <KV k="待自动" v={autoCount + ' 人'} />
        <KV k="待手动" v={manual.length + ' 人'} tone={manual.length > 0 ? 'gold' : undefined} />
        {manual.length === 0 && autoCount === 0 ? <Empty>暂无修为圆满的弟子</Empty> : null}
        {manual.slice(0, 3).map((entry) => (
          <ListRow
            key={entry.character.id}
            dot="r"
            title={entry.character.name}
            sub={
              realmLabel(entry.character.realm, entry.character.stage) +
              ' · 成功率 ' +
              Math.round(entry.preview.chance * 100) +
              '%（低于 20%，需手动）'
            }
            onClick={() => openModal({ kind: 'character', charId: entry.character.id })}
          />
        ))}
        <div className="btnrow" style={{ padding: '8px 0 0' }}>
          <Btn
            tone="gold"
            disabled={manual.length + autoCount === 0}
            title="对本宗所有修为圆满且条件满足的弟子逐个判定突破（含成功率低于 20% 者）"
            onClick={() => dispatch({ kind: 'breakthroughAll' })}
          >
            一键突破（{manual.length + autoCount} 人）
          </Btn>
        </div>
        {game.autoBreakthrough ? (
          <div style={{ marginTop: 8, fontSize: 10, color: 'var(--muted)', lineHeight: 1.7 }}>
            回合结算时，成功率 ≥20% 的弟子自动突破；低于 20% 的留给你决定。
          </div>
        ) : (
          <div style={{ marginTop: 8, fontSize: 10, color: 'var(--muted)', lineHeight: 1.7 }}>
            自动突破已关闭：所有圆满弟子都要手动处理（可在菜单重新开启）。
          </div>
        )}
      </Section>

      <Section title="秘境" note={dungeons.length + ' 处'}>
        {dungeons.length === 0 ? <Empty>暂无可用秘境</Empty> : null}
        {dungeons.map((preview) => (
          <ListRow
            key={preview.dungeon.id}
            dot={preview.reason ? '' : 'g'}
            title={preview.dungeon.name + ' · ' + preview.dungeon.tier + ' 阶'}
            sub={
              preview.reason
                ? preview.reason
                : '难度 ' + fmtInt(preview.difficulty) + ' · ' + preview.distance + ' 格'
            }
            side={preview.reason ? '不可' : '可闯'}
            onClick={() => openModal({ kind: 'dungeon', cityId: capital ? capital.id : undefined })}
          />
        ))}
        <div className="btnrow" style={{ padding: '8px 0 0' }}>
          <Btn tone="dim" disabled={!capital} onClick={() => openModal({ kind: 'dungeon', cityId: capital ? capital.id : undefined })}>
            查看全部秘境
          </Btn>
        </div>
      </Section>

      <Section title="诸方势力">
        {diplomacyRows(game).map((row) => (
          <div className="faction-row" key={row.factionId}>
            <span className="flag" style={{ background: row.color }} />
            <b>{row.name}</b>
            <span>
              {stanceName(row.stance)} · {row.relation > 0 ? '+' : ''}
              {Math.round(row.relation)} · {row.cities} 城
            </span>
          </div>
        ))}
        <div className="faction-row">
          <span className="flag" style={{ background: '#5c6660' }} />
          <b>无主之地</b>
          <span>{neutralCities} 城 · 中立</span>
        </div>
        {alliance ? (
          <div className="faction-row">
            <span className="flag" style={{ background: '#c9a961' }} />
            <b>{alliance.name}</b>
            <span>
              盟主 {game.factions[alliance.leaderId]?.name ?? '—'} · {alliance.members.length} 家
            </span>
          </div>
        ) : null}
      </Section>

      <Section title="材料仓库" note={fmtInt(totalMaterials)}>
        {[5, 4, 3, 2, 1].map((tier) => (
          <KV key={tier} k={tier + ' 阶材料'} v={fmtInt(materialTotals[tier] ?? 0)} />
        ))}
        <div className="btnrow" style={{ padding: '8px 0 0' }}>
          <Btn tone="gold" onClick={() => openModal({ kind: 'warehouse' })}>
            打开材料仓库
          </Btn>
        </div>
        <div style={{ marginTop: 8, fontSize: 10, color: 'var(--muted)', lineHeight: 1.7 }}>
          灵草 / 矿石 / 兽材 / 灵玉 / 遗物共 25 种；可在仓库查看来源、按阶筛选与坊市买卖。
        </div>
      </Section>

      <Section title="宗门状态">
        <KV k="山门" v={capital ? capital.name : '—'} />
        <KV k="弟子" v={characters.length + ' 人'} />
        <KV k="最强" v={strongest ? strongest.name : '—'} />
        <KV k="平均忠诚" v={avgLoyalty} tone={avgLoyalty < 50 ? 'down' : undefined} />
      </Section>
    </aside>
  )
}
