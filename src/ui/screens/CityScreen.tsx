/** 城池面板：对应效果图 02_city */
import { useState } from 'react'
import { useGameStore } from '../../store/gameStore'
import type { BuildingKey, City, GameState, OfficialRole } from '../../core/types'
import {
  buildOption,
  cityDefensePower,
  cityEconomy,
  cityUpgradeOption,
  officialCandidates,
  sacrificeQuote,
  usedSlots,
} from '../../core/selectors'
import { BUILDINGS, BUILDING_KEYS, buildingMaxLevel } from '../../core/data/buildings'
import { CITY_LEVELS } from '../../core/data/cityLevels'
import { realmLabel } from '../../core/data/realms'
import { COMPREHENSIONS, ROOTS } from '../../core/data/attributes'
import { charactersInCity } from '../../core/state'
import { fmtInt, fmtSigned } from '../../core/format'
import { EVIL_SACRIFICE_GOAL, SACRIFICE_MIN_POP } from '../../core/data/victories'
import { Bar, Empty, Tag } from '../components/Basics'
import { CharacterRoster, rosterRowsOf } from '../components/Roster'
import { Btn, Sheet } from '../components/Controls'
import { CityArt } from '../illustrations'

const ROLE_LABEL: Record<OfficialRole, string> = { mayor: '城主', general: '主将', sheriff: '治安官' }

function BuildPicker(props: {
  game: GameState
  city: City
  mode: BuildingKey | 'new'
  onClose: () => void
}) {
  const dispatch = useGameStore((state) => state.dispatch)
  const { game, city, mode } = props
  const keys = mode === 'new' ? BUILDING_KEYS.filter((key) => !(city.buildings[key] ?? 0)) : [mode]

  return (
    <div className="picker" onClick={props.onClose}>
      <div className="picker-sheet" onClick={(event) => event.stopPropagation()}>
        <div className="picker-head">
          <span className="tt">{mode === 'new' ? '营建 · 选择建筑' : '扩建 · ' + (BUILDINGS[mode]?.name ?? '')}</span>
          <button type="button" className="close" style={{ marginLeft: 'auto' }} onClick={props.onClose}>
            ×
          </button>
        </div>
        <div className="picker-list">
          {keys.length === 0 ? <Empty>没有可建造的建筑</Empty> : null}
          {keys.map((key) => {
            const def = BUILDINGS[key]
            const option = buildOption(game, city, key)
            const current = city.buildings[key] ?? 0
            return (
              <button
                type="button"
                key={key}
                className="picker-row"
                disabled={!!option.reason}
                title={option.reason ?? ''}
                onClick={() => {
                  if (dispatch({ kind: 'build', cityId: city.id, building: key })) props.onClose()
                }}
              >
                <span className="ico">{def.glyph}</span>
                <span className="info">
                  <span className="nm">
                    {def.name} {current > 0 ? 'Lv.' + current + ' → Lv.' + option.nextLevel : 'Lv.1'}
                    {' · 上限 Lv.' + option.maxLevel}
                    {current >= buildingMaxLevel(def, city.level) ? '（已满）' : ''}
                  </span>
                  <span className="eff">
                    {def.desc}
                    {option.reason ? ' · ' + option.reason : ''}
                  </span>
                </span>
                <span className="cost">
                  {fmtInt(option.cost)} 灵石
                  <br />
                  {option.turns} 回合
                </span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

export function CityScreen({ cityId }: { cityId: string }) {
  const game = useGameStore((state) => state.game)
  const closeModal = useGameStore((state) => state.closeModal)
  const openModal = useGameStore((state) => state.openModal)
  const dispatch = useGameStore((state) => state.dispatch)
  const [picker, setPicker] = useState<BuildingKey | 'new' | null>(null)

  const city = game.cities[cityId]
  if (!city) return null

  const isOwn = city.owner === game.playerId
  const level = CITY_LEVELS[city.level]
  const economy = cityEconomy(game, city)
  const defense = cityDefensePower(game, city)
  const garrison = charactersInCity(game, city.id)
  const built = Object.entries(city.buildings).filter(([, value]) => !!value && value > 0)
  const freeSlots = Math.max(0, level.slots - usedSlots(city))
  const offers = game.offers.filter((offer) => offer.cityId === city.id)
  const canBuild = isOwn && city.queue.length < 2
  const upgrade = cityUpgradeOption(game, city)
  const sacrifice = sacrificeQuote(game, city)

  return (
    <Sheet
      title={city.name}
      subtitle={
        (city.owner ? game.factions[city.owner]?.name : '无主') +
        ' · ' + city.region + ' · 灵气 ' +
        (built.some(([key]) => key === 'spirit') ? '浓郁' : '平常')
      }
      onClose={closeModal}
      className="city"
      headExtra={<span className="lv">{level.name}</span>}
    >
      <div className="citybody">
        <div className="city-left">
          <div className="art">
            <CityArt terrain={city.terrain} capital={city.isCapital} />
            <span className="cap">
              {city.name} · {city.specialty}
            </span>
          </div>

          <div className="statline">
            <div className="row">
              <span className="k">人口</span>
              <span className="v">
                {fmtInt(city.population)} / {fmtInt(economy.popCap)}
              </span>
            </div>
            <Bar value={city.population / economy.popCap} />
            <div className="row">
              <span className="k">粮食</span>
              <span className="v jade">{fmtSigned(economy.foodNet)} / 年</span>
            </div>
            <div className="row">
              <span className="k">灵石</span>
              <span className="v">{fmtSigned(economy.netStone)} / 年</span>
            </div>
            <div className="row">
              <span className="k">忠诚</span>
              <span className="v">
                {Math.round(city.loyalty)} / 100
              </span>
            </div>
            <Bar value={city.loyalty / 100} tone={city.loyalty < 40 ? 'red' : ''} />
          </div>

          <div style={{ marginTop: 14, fontSize: 11, lineHeight: 1.9, color: 'var(--muted)' }}>{city.flavor}</div>

          <h3 className="sub" style={{ marginTop: 16 }}>
            城池扩建
            <small>
              {level.name}
              {upgrade.nextLevel ? ' → ' + upgrade.nextName : ' · 已至王城'}
            </small>
          </h3>
          <div className="queue-item">
            <div className="row">
              <span>
                {upgrade.nextLevel ? '扩建为' + upgrade.nextName : '已是最高等级'}
              </span>
              <span className="num">{upgrade.nextLevel ? fmtInt(upgrade.cost) + ' 灵石' : '—'}</span>
            </div>
            <Bar thin value={city.upgrade ? 1 - city.upgrade.remainingTurns / Math.max(1, city.upgrade.totalTurns) : 0} />
            <div style={{ fontSize: 10, color: 'var(--muted)', lineHeight: 1.8 }}>
              人口 {Math.round(upgrade.popRatio * 100)}%（需 25%） · 忠诚 {Math.round(city.loyalty)}（需 50） · 工期 {upgrade.turns} 回合
              <br />
              升级收益：人口上限 {fmtInt(level.popCap)} → {upgrade.nextLevel ? fmtInt(CITY_LEVELS[upgrade.nextLevel].popCap) : fmtInt(level.popCap)}，
              槽位 {level.slots} → {upgrade.nextLevel ? CITY_LEVELS[upgrade.nextLevel].slots : level.slots}，
              城防 {level.defense.toFixed(1)} → {upgrade.nextLevel ? CITY_LEVELS[upgrade.nextLevel].defense.toFixed(1) : level.defense.toFixed(1)}
            </div>
            {city.upgrade ? (
              <div style={{ marginTop: 8 }}>
                <Bar thin value={1 - city.upgrade.remainingTurns / Math.max(1, city.upgrade.totalTurns)} tone="gold" />
                <div style={{ fontSize: 11, color: 'var(--gold)', fontFamily: 'var(--font-num)' }}>
                  扩建中 · 剩余 {city.upgrade.remainingTurns} 回合
                </div>
              </div>
            ) : (
              <Btn
                size="sm"
                tone="gold"
                disabled={!isOwn || !!upgrade.reason}
                title={upgrade.reason ?? ''}
                onClick={() => dispatch({ kind: 'upgradeCity', cityId: city.id })}
              >
                扩建（{upgrade.turns} 回合）
              </Btn>
            )}
            {isOwn && upgrade.reason && !city.upgrade ? (
              <div style={{ marginTop: 6, fontSize: 10, color: 'var(--danger)' }}>{upgrade.reason}</div>
            ) : null}
          </div>

          <h3 className="sub" style={{ marginTop: 16 }}>
            城池特性
          </h3>
          <div className="tags">
            <Tag>{city.specialty}</Tag>
            <Tag tone="gold">{level.name} · {level.slots} 槽位</Tag>
            {city.isCapital && !city.specialty.includes('山门') ? <Tag tone="gold">宗门山门</Tag> : null}
            {city.loyalty < 40 ? <Tag tone="red">民心不稳</Tag> : null}
          </div>
        </div>

        <div className="city-mid">
          <h3 className="sub">
            城池建筑
            <small>
              {built.length} / {level.slots} 槽位
            </small>
          </h3>
          <div className="blds">
            {built.map(([key, value]) => {
              const def = BUILDINGS[key]
              if (!def) return null
              return (
                <button
                  type="button"
                  className="bld"
                  key={key}
                  disabled={!isOwn}
                  onClick={() => setPicker(key)}
                  title={def.desc}
                >
                  <div className="ico">{def.glyph}</div>
                  <div className="nm">{def.name}</div>
                  <div className="lv">Lv.{value}</div>
                </button>
              )
            })}
            {Array.from({ length: freeSlots }).map((_, index) => (
              <button
                type="button"
                className="bld empty"
                key={'empty-' + index}
                disabled={!canBuild}
                onClick={() => setPicker('new')}
                title={canBuild ? '营建新建筑' : '建造队列已满或非本方城池'}
              >
                ＋ 空闲
              </button>
            ))}
            {city.queue.map((order) => (
              <div className="bld building" key={'q-' + order.building + order.targetLevel}>
                <div className="ico">{BUILDINGS[order.building]?.glyph ?? '建'}</div>
                <div className="nm">{BUILDINGS[order.building]?.name ?? order.building}</div>
                <div className="lv">营建 {order.remainingTurns} 回合</div>
              </div>
            ))}
          </div>

          <h3 className="sub" style={{ marginTop: 18 }}>
            建造队列
            <small>
              {city.queue.length} / 2
            </small>
          </h3>
          {city.queue.length === 0 ? <Empty>队列空闲</Empty> : null}
          {city.queue.map((order, index) => (
            <div className="queue-item" key={order.building + index}>
              <div className="row">
                <span>
                  {BUILDINGS[order.building]?.name ?? order.building} · Lv.{order.targetLevel}
                </span>
                <span className="num">剩 {order.remainingTurns} 回合</span>
              </div>
              <Bar thin value={1 - order.remainingTurns / Math.max(1, order.totalTurns)} />
              {isOwn ? (
                <Btn
                  size="sm"
                  tone="dim"
                  onClick={() => dispatch({ kind: 'cancelBuild', cityId: city.id, index })}
                >
                  取消（返还一半）
                </Btn>
              ) : null}
            </div>
          ))}

          <h3 className="sub" style={{ marginTop: 18 }}>
            作坊与秘境
          </h3>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Btn
              size="sm"
              disabled={!isOwn || !(city.buildings.alchemy ?? 0)}
              title={city.buildings.alchemy ? '炼制丹药' : '需先建造丹房'}
              onClick={() => openModal({ kind: 'craft', cityId: city.id, initialKind: 'pill' })}
            >
              丹房 · 炼丹{city.buildings.alchemy ? ' Lv.' + city.buildings.alchemy : '（未建）'}
            </Btn>
            <Btn
              size="sm"
              disabled={!isOwn || !(city.buildings.forge ?? 0)}
              title={city.buildings.forge ? '炼制武器 / 护甲 / 饰品 / 法宝' : '需先建造器坊'}
              onClick={() => openModal({ kind: 'craft', cityId: city.id, initialKind: 'weapon' })}
            >
              器坊 · 炼器{city.buildings.forge ? ' Lv.' + city.buildings.forge : '（未建）'}
            </Btn>
            <Btn
              size="sm"
              disabled={!isOwn || !(city.buildings.talisman ?? 0)}
              title={city.buildings.talisman ? '绘制符箓' : '需先建造符堂'}
              onClick={() => openModal({ kind: 'craft', cityId: city.id, initialKind: 'talisman' })}
            >
              符堂 · 绘符{city.buildings.talisman ? ' Lv.' + city.buildings.talisman : '（未建）'}
            </Btn>
            <Btn
              size="sm"
              disabled={!isOwn || !(city.buildings.library ?? 0)}
              title={city.buildings.library ? '抄录功法书' : '需先建造藏经阁'}
              onClick={() => openModal({ kind: 'craft', cityId: city.id, initialKind: 'manual' })}
            >
              藏经阁 · 抄录{city.buildings.library ? ' Lv.' + city.buildings.library : '（未建）'}
            </Btn>
            <Btn size="sm" tone="dim" disabled={!isOwn} onClick={() => openModal({ kind: 'dungeon', cityId: city.id })}>
              秘境 · 派遣弟子
            </Btn>
            <Btn size="sm" tone="dim" disabled={!isOwn} onClick={() => openModal({ kind: 'reinforce', fromCityId: city.id })}>
              调兵 · 驰援友城
            </Btn>
            <Btn size="sm" tone="dim" disabled={!isOwn} onClick={() => openModal({ kind: 'covert', cityId: city.id })}>
              密战 · 刺杀 / 单挑
            </Btn>
          </div>

          <h3 className="sub" style={{ marginTop: 18 }}>
            城池产出
          </h3>
          <div className="outputs">
            <div className="cell">
              <div className="k">税收</div>
              <div className="v">{fmtSigned(economy.tax)}</div>
            </div>
            <div className="cell">
              <div className="k">修士副产</div>
              <div className="v">{fmtSigned(economy.charOutput)}</div>
            </div>
            <div className="cell">
              <div className="k">矿脉 / 资源点</div>
              <div className="v">{fmtSigned(economy.siteStone)}</div>
            </div>
            <div className="cell">
              <div className="k">粮食盈余</div>
              <div className="v jade">{fmtSigned(economy.foodNet)}</div>
            </div>
          </div>

          <h3 className="sub" style={{ marginTop: 18 }}>
            税率与政策
          </h3>
          <div style={{ display: 'flex', gap: 8 }}>
            {[
              { rate: 0.1, label: '轻税 10%' },
              { rate: 0.15, label: '常税 15%' },
              { rate: 0.25, label: '重税 25%' },
            ].map((option) => (
              <Btn
                key={option.rate}
                size="sm"
                tone={Math.abs(city.taxRate - option.rate) < 0.001 ? 'gold' : 'dim'}
                disabled={!isOwn}
                onClick={() => dispatch({ kind: 'setTax', cityId: city.id, rate: option.rate })}
              >
                {option.label}
              </Btn>
            ))}
          </div>
          <div style={{ marginTop: 10, fontSize: 10, color: 'var(--muted)', lineHeight: 1.8 }}>
            轻税：忠诚 +2/年；重税：忠诚 -3/年，但税收显著提高。忠诚低于 30 有叛乱风险。
          </div>

          <h3 className="sub" style={{ marginTop: 18 }}>
            邪祭 · 血祀
            <small>
              血值 {fmtInt(game.ritual.blood)} / {fmtInt(EVIL_SACRIFICE_GOAL)}
            </small>
          </h3>
          <div className="queue-item">
            <div className="row">
              <span>
                献祭 {fmtInt(sacrifice.popCost)} 人口
                {sacrifice.altarLevel > 0 ? ' · 祭坛 Lv.' + sacrifice.altarLevel : ' · 未建祭坛'}
              </span>
              <span className="num">血值 +{sacrifice.bloodGain}</span>
            </div>
            <Bar thin value={game.ritual.blood / EVIL_SACRIFICE_GOAL} tone="red" />
            <div style={{ fontSize: 10, color: 'var(--muted)', lineHeight: 1.8 }}>
              每次献祭：人口 −{fmtInt(sacrifice.popCost)}、忠诚 −{sacrifice.loyaltyCost}，献祭后至少保留 {fmtInt(SACRIFICE_MIN_POP)} 人。
              全城忠诚额外 −2、声望 −5、天下关系 −4 起；血值越高反噬概率越高（本次 {Math.round(sacrifice.backlashChance * 100)}%）。
              <br />
              每回合只能血祭一次；同一座城需冷却 4 回合。需先建造「血祭坛」。
            </div>
            <div className="tags" style={{ marginTop: 6 }}>
              <Tag tone={sacrifice.altarLevel > 0 ? 'gold' : 'red'}>
                {sacrifice.altarLevel > 0 ? '血祭坛 Lv.' + sacrifice.altarLevel : '需血祭坛'}
              </Tag>
              {sacrifice.cityCooldown > 0 ? <Tag tone="red">城池冷却 {sacrifice.cityCooldown} 回合</Tag> : null}
              {sacrifice.globalUsed ? <Tag tone="red">本回合已血祭</Tag> : null}
            </div>
            <Btn
              size="sm"
              tone="dim"
              disabled={!sacrifice.allowed}
              title={sacrifice.reason ?? '以人口献祭，换取邪祭血值'}
              onClick={() => dispatch({ kind: 'sacrifice', cityId: city.id })}
            >
              设坛血祭
            </Btn>
            {!sacrifice.allowed ? (
              <div style={{ marginTop: 6, fontSize: 10, color: 'var(--danger)' }}>{sacrifice.reason}</div>
            ) : null}
          </div>
        </div>

        <div className="city-right">
          <h3 className="sub">职位</h3>
          {(['mayor', 'general', 'sheriff'] as OfficialRole[]).map((role) => {
            const candidates = officialCandidates(game, city, role)
            const value = city.officials[role] ?? ''
            return (
              <div className="official" key={role}>
                <span className="pos">{ROLE_LABEL[role]}</span>
                <select
                  value={value}
                  disabled={!isOwn}
                  onChange={(event) =>
                    dispatch({
                      kind: 'assign',
                      cityId: city.id,
                      role,
                      charId: event.target.value || null,
                    })
                  }
                  style={{ flex: 1, minWidth: 0 }}
                >
                  <option value="">空缺</option>
                  {candidates.map((candidate) => (
                    <option key={candidate.id} value={candidate.id} disabled={!candidate.eligible}>
                      {candidate.name + ' · ' + candidate.realmLabel + (candidate.reason ? '（' + candidate.reason + '）' : '')}
                    </option>
                  ))}
                </select>
              </div>
            )
          })}
          <div style={{ marginTop: 6, fontSize: 10, color: 'var(--muted)' }}>
            城主与主将需接近城池等级修为；任命会立即影响产出与守军。
          </div>

          <h3 className="sub" style={{ marginTop: 16 }}>
            驻军
            <small>
              {garrison.length} 人 · 战力 {fmtInt(defense)}
            </small>
          </h3>
          <CharacterRoster
            key={city.id}
            rows={rosterRowsOf(game, garrison)}
            onPick={(charId) => openModal({ kind: 'character', charId })}
            empty="无修士驻守"
          />

          <h3 className="sub" style={{ marginTop: 16 }}>
            待入门的弟子
            <small>{offers.length}</small>
          </h3>
          {offers.length === 0 ? <Empty>暂无候选</Empty> : null}
          {offers.map((offer) => {
            const character = game.characters[offer.characterId]
            if (!character) return null
            return (
              <div className="queue-item" key={offer.id}>
                <div className="row">
                  <span>{character.name}</span>
                  <span className="num">{offer.cost} 灵石</span>
                </div>
                <div style={{ fontSize: 10, color: 'var(--muted)', margin: '4px 0 8px' }}>
                  {realmLabel(character.realm, character.stage)} · {ROOTS[character.root].name.replace('灵根', '')} · 悟性{COMPREHENSIONS[character.comprehension].name}
                </div>
                {isOwn ? (
                  <div style={{ display: 'flex', gap: 8 }}>
                    <Btn size="sm" tone="gold" onClick={() => dispatch({ kind: 'recruit', offerId: offer.id })}>
                      收入门下
                    </Btn>
                    <Btn size="sm" tone="dim" onClick={() => dispatch({ kind: 'dismissOffer', offerId: offer.id })}>
                      婉拒
                    </Btn>
                  </div>
                ) : null}
              </div>
            )
          })}

          <div className="btnrow" style={{ padding: '16px 0 0' }}>
            <Btn tone="gold" disabled={!isOwn} onClick={() => openModal({ kind: 'attack', fromCityId: city.id })}>
              出征
            </Btn>
            <Btn tone="dim" onClick={closeModal}>
              关闭
            </Btn>
          </div>
          <div style={{ marginTop: 10, fontSize: 10, color: 'var(--muted)', lineHeight: 1.8 }}>
            驻军低于城池等级 ×2 时，忠诚每年 -2，叛乱概率上升。
          </div>
        </div>
      </div>

      {picker ? <BuildPicker game={game} city={city} mode={picker} onClose={() => setPicker(null)} /> : null}
    </Sheet>
  )
}
