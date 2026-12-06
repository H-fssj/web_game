/** 左栏：势力概览、胜利进度、突破待办、待决事务、秘境、诸方势力、宗门状态 */
import { useGameStore } from '../../store/gameStore'
import type { GameState } from '../../core/types'
import {
  activeSectPolicy,
  autoBreakthroughList,
  dungeonPreview,
  factionOverviewRows,
  factionSummary,
  inventoryTotal,
  manualBreakthroughList,
  sectPoliticsView,
  victoryProgress,
} from '../../core/selectors'
import { storylineView } from '../../core/sim/storylines'
import { realmLabel } from '../../core/data/realms'
import { tierTotals } from '../../core/data/materials'
import { allianceOf } from '../../core/diplomacy'
import { fogStats } from '../../core/fog'
import { fmtInt, fmtSigned } from '../../core/format'
import { Bar, Empty, KV, ListRow, Section } from '../components/Basics'
import { Btn } from '../components/Controls'
import { FactionList } from '../components/FactionList'
import { TodoList } from '../components/TodoList'
import { VictoryList } from '../components/VictoryList'

function factionPolicyRemaining(game: GameState): number {
  const until = game.factions[game.playerId]?.politics?.policyUntilTurn ?? 0
  return Math.max(0, until - game.turn)
}

export function LeftPanel() {
  const game = useGameStore((state) => state.game)
  const openModal = useGameStore((state) => state.openModal)
  const dispatch = useGameStore((state) => state.dispatch)

  const playerId = game.playerId
  const summary = factionSummary(game, playerId)
  const victory = victoryProgress(game)
  const fog = fogStats(game)
  const alliance = allianceOf(game, playerId)
  const playerMaterials = game.factions[playerId].resources.materials
  const materialTotals = tierTotals(playerMaterials)
  const totalMaterials = Object.values(playerMaterials).reduce((sum, amount) => sum + amount, 0)
  const totalItems = inventoryTotal(game, playerId)
  const politics = sectPoliticsView(game, playerId)
  const policy = activeSectPolicy(game, playerId)
  const storyline = storylineView(game, playerId)
  const ownedCities = Object.values(game.cities).filter((city) => city.owner === playerId)
  const buildOrders = ownedCities.flatMap((city) => city.queue.map((order) => ({ city, order })))
  const legions = Object.values(game.legions).filter((legion) => legion.factionId === playerId)
  const upgrades = ownedCities.filter((city) => city.upgrade)
  const todoCount = game.offers.length + buildOrders.length + legions.length + upgrades.length
  const factionRows = factionOverviewRows(game)

  const manual = manualBreakthroughList(game, playerId)
  const auto = autoBreakthroughList(game, playerId)
  const autoCount = game.autoBreakthrough ? auto.length : 0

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
        <VictoryList victory={victory} />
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
        <TodoList
          game={game}
          buildOrders={buildOrders}
          legions={legions}
          upgrades={upgrades}
          onOpenCity={(cityId) => openModal({ kind: 'city', cityId })}
          onOpenLegion={(legionId) => openModal({ kind: 'legion', legionId })}
        />
      </Section>

      <Section title="宗门权斗" note={'权威 ' + Math.round(politics.authority)}>
        <KV
          k="掌门权威"
          v={Math.round(politics.authority) + ' / 100'}
          tone={politics.authority < 45 ? 'down' : 'up'}
        />
        <Bar value={politics.authority / 100} tone={politics.authority < 45 ? 'red' : 'gold'} />
        <KV k="宗门动荡" v={Math.round(politics.unrest) + ' / 100'} tone={politics.unrest > 45 ? 'down' : undefined} />
        {politics.cliques.map((clique) => (
          <div className="faction-row" key={clique.key}>
            <span className="flag" style={{ background: clique.color }} />
            <b>{clique.name}</b>
            <span>
              影响 {Math.round(clique.influence)}% · {clique.members} 人
            </span>
          </div>
        ))}
        <KV
          k="当行国策"
          v={policy ? policy.name + '（剩余 ' + factionPolicyRemaining(game) + ' 回合）' : '未颁布'}
          tone={policy ? 'gold' : undefined}
        />
        {storyline ? (
          <div className="storyline-warning">
            人物线 · {storyline.name}：{storyline.title}
            <div className="btnrow" style={{ padding: '8px 0 0' }}>
              <Btn size="sm" tone="gold" onClick={() => openModal({ kind: 'sect' })}>
                处理人物线
              </Btn>
            </div>
          </div>
        ) : null}
        {politics.coup ? (
          <div className="coup-warning">
            {politics.coup.name}逼宫：{politics.coup.demand}
            <br />
            最后期限：第 {politics.coup.deadlineTurn} 回合
            <div className="btnrow" style={{ padding: '8px 0 0' }}>
              <Btn size="sm" tone="gold" onClick={() => openModal({ kind: 'sect' })}>
                处理逼宫
              </Btn>
            </div>
          </div>
        ) : (
          <div className="btnrow" style={{ padding: '8px 0 0' }}>
            <Btn size="sm" tone="dim" onClick={() => openModal({ kind: 'sect' })}>
              打开宗门权斗
            </Btn>
          </div>
        )}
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

      <Section title="诸方势力" note={factionRows.length + ' 家'}>
        <FactionList rows={factionRows} variant="stance" maxHeight={170} />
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

      <Section title="仓库" note={fmtInt(totalMaterials) + ' 材料 · ' + totalItems + ' 成品'}>
        <div className="kv-grid">
          {[5, 4, 3, 2, 1].map((tier) => (
            <KV key={tier} k={tier + ' 阶材料'} v={fmtInt(materialTotals[tier] ?? 0)} />
          ))}
        </div>
        <KV k="丹药 / 装备 / 宝物" v={totalItems + ' 件'} />
        <div className="btnrow" style={{ padding: '8px 0 0' }}>
          <Btn tone="gold" onClick={() => openModal({ kind: 'warehouse' })}>
            打开仓库
          </Btn>
        </div>
        <div style={{ marginTop: 8, fontSize: 10, color: 'var(--muted)', lineHeight: 1.7 }}>
          材料与成品已合并入库；按品类标签查看，符纂等新品类以后会自动出现在仓库里。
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
