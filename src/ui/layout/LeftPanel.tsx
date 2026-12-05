/** 左栏：势力概览、胜利进度、待决事务、诸方势力、宗门状态 */
import { useGameStore } from '../../store/gameStore'
import { charPower, factionSummary, victoryProgress } from '../../core/selectors'
import { REALMS } from '../../core/data/realms'
import { fmtInt, fmtSigned } from '../../core/format'
import { Bar, Empty, KV, ListRow, Section } from '../components/Basics'

export function LeftPanel() {
  const game = useGameStore((state) => state.game)
  const openModal = useGameStore((state) => state.openModal)
  const selectCity = useGameStore((state) => state.selectCity)

  const playerId = game.playerId
  const summary = factionSummary(game, playerId)
  const victory = victoryProgress(game)
  const ownedCities = Object.values(game.cities).filter((city) => city.owner === playerId)
  const buildOrders = ownedCities.flatMap((city) =>
    city.queue.map((order) => ({ city, order })),
  )
  const legions = Object.values(game.legions).filter((legion) => legion.factionId === playerId)
  const todoCount = game.offers.length + buildOrders.length + legions.length

  const factions = Object.values(game.factions)
  const neutralCities = Object.values(game.cities).filter((city) => !city.owner).length
  const capital = ownedCities.find((city) => city.isCapital) ?? ownedCities[0] ?? null
  const characters = Object.values(game.characters).filter((character) => character.factionId === playerId)
  const strongest = [...characters].sort((a, b) => b.realm - a.realm || b.stage - a.stage)[0] ?? null
  const avgLoyalty = characters.length
    ? Math.round(characters.reduce((sum, character) => sum + character.loyalty, 0) / characters.length)
    : 0

  return (
    <aside className="left panel scroll">
      <Section title="势力概览" note={'第 ' + game.turn + ' 回合'}>
        <KV k="城池" v={summary.cities + ' / ' + victory.conquest.total} />
        <KV k="修士" v={summary.characters} />
        <KV k="总战力" v={fmtInt(summary.power)} />
        <KV k="灵石 / 年" v={fmtSigned(summary.netStone)} tone={summary.netStone >= 0 ? 'up' : 'down'} />
        <KV k="粮食 / 年" v={fmtSigned(summary.netFood)} tone={summary.netFood >= 0 ? 'up' : 'down'} />
      </Section>

      <Section title="胜利进度">
        <KV k="九仙降世" v="0 / 9" title="v0.2 开放" />
        <Bar value={0} tone="gold" />
        <KV k="统一征服" v={victory.conquest.current + ' / ' + victory.conquest.total} />
        <Bar value={victory.conquest.current / victory.conquest.total} />
        <KV k="邪祭圣器" v="0 / 3" title="v0.2 开放" />
        <Bar value={0} tone="red" />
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
      </Section>

      <Section title="诸方势力">
        {factions.map((faction) => {
          const factionPower = Object.values(game.characters)
            .filter((character) => character.factionId === faction.id)
            .reduce((sum, character) => sum + charPower(game, character), 0)
          const cities = Object.values(game.cities).filter((city) => city.owner === faction.id).length
          return (
            <div className="faction-row" key={faction.id}>
              <span className="flag" style={{ background: faction.color }} />
              <b>{faction.name}</b>
              <span>
                {cities} 城 · {fmtInt(factionPower)}
              </span>
            </div>
          )
        })}
        <div className="faction-row">
          <span className="flag" style={{ background: '#5c6660' }} />
          <b>散修联盟</b>
          <span>{neutralCities} 城 · 中立</span>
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
