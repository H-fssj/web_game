/** 秘境：选城、选秘境、编队、出发，展示判定结果 */
import { useMemo, useState } from 'react'
import { useGameStore } from '../../store/gameStore'
import type { ExploreResult } from '../../core/sim/dungeon'
import { charPower, dungeonPreview } from '../../core/selectors'
import { DUNGEON_MAX_PARTY, DUNGEON_RANGE, DUNGEON_SEEDS } from '../../core/data/dungeons'
import { charactersInCity } from '../../core/state'
import { realmLabel } from '../../core/data/realms'
import { fmtInt } from '../../core/format'
import { Empty, KV, Section, Tag } from '../components/Basics'
import { Sheet } from '../components/Controls'

export function DungeonScreen({
  initialCityId,
  initialDungeonId,
}: {
  initialCityId?: string
  initialDungeonId?: string
}) {
  const game = useGameStore((state) => state.game)
  const closeModal = useGameStore((state) => state.closeModal)
  const dispatchWithResult = useGameStore((state) => state.dispatchWithResult)

  const ownedCities = useMemo(
    () => Object.values(game.cities).filter((city) => city.owner === game.playerId),
    [game],
  )
  const [cityId, setCityId] = useState<string>(
    initialCityId && game.cities[initialCityId]?.owner === game.playerId
      ? initialCityId
      : ownedCities[0]?.id ?? '',
  )
  const [dungeonId, setDungeonId] = useState<string>(
    initialDungeonId && game.dungeons[initialDungeonId] ? initialDungeonId : DUNGEON_SEEDS[0]?.id ?? '',
  )
  const [picked, setPicked] = useState<string[]>([])
  const [result, setResult] = useState<ExploreResult | null>(null)

  const city = game.cities[cityId]
  if (!city) return <Sheet title="秘境" onClose={closeModal} className="dungeon"><Empty>没有可用的城池</Empty></Sheet>

  const dungeon = game.dungeons[dungeonId]
  const preview = dungeon ? dungeonPreview(game, dungeon, city) : null
  const roster = charactersInCity(game, city.id)
  const available = roster.filter(
    (character) =>
      (character.injuredUntilTurn <= game.turn && character.expeditionTurn < game.turn) ||
      picked.includes(character.id),
  )
  const party = picked
    .map((id) => game.characters[id])
    .filter((character): character is NonNullable<typeof character> => !!character)
  const power = party.reduce((sum, character) => sum + charPower(game, character), 0)
  const chance = preview ? Math.min(0.95, Math.max(0.1, power / (power + preview.difficulty))) : 0
  const canGo =
    !!preview &&
    !preview.reason &&
    party.length > 0 &&
    party.length <= DUNGEON_MAX_PARTY &&
    city.owner === game.playerId

  const toggle = (id: string) => {
    setPicked((current) => {
      if (current.includes(id)) return current.filter((item) => item !== id)
      if (current.length >= DUNGEON_MAX_PARTY) return current
      return [...current, id]
    })
  }

  return (
    <Sheet
      title="秘境"
      subtitle={city.name + ' · 秘境按地形寻路代价判定，需 ≤' + DUNGEON_RANGE}
      onClose={closeModal}
      className="dungeon"
    >
      <div className="dungeonbody">
        <div className="dungeon-left">
          <Section title="出发城池" note={ownedCities.length + ' 座'}>
            <div className="dungeon-cities">
              {ownedCities.map((owned) => (
                <button
                  key={owned.id}
                  type="button"
                  className={'target-row' + (owned.id === cityId ? ' on' : '')}
                  onClick={() => {
                    setCityId(owned.id)
                    setPicked([])
                    setResult(null)
                  }}
                >
                  <span className="nm">{owned.name}</span>
                  <span className="own">{owned.level} 级</span>
                  <span className="pw">守军 {fmtInt(owned.garrison.militia)}</span>
                </button>
              ))}
            </div>
          </Section>

          <Section title="秘境列表" note={DUNGEON_SEEDS.length + ' 处'}>
            {DUNGEON_SEEDS.map((seed) => {
              const instance = game.dungeons[seed.id]
              if (!instance) return null
              const info = dungeonPreview(game, instance, city)
              return (
                <button
                  key={seed.id}
                  type="button"
                  className={'target-row dungeon-row' + (seed.id === dungeonId ? ' on' : '')}
                  onClick={() => {
                    setDungeonId(seed.id)
                    setResult(null)
                  }}
                >
                  <span className="nm">{seed.name}</span>
                  <span className="own">{seed.tier} 阶</span>
                  <span className="pw">
                    {info.reason ? info.reason : '难度 ' + fmtInt(info.difficulty) + ' · 路径 ' + info.distance + ' 格'}
                  </span>
                </button>
              )
            })}
          </Section>
        </div>

        <div className="dungeon-main">
          {dungeon && preview ? (
            <>
              <div className="dungeon-hero">
                <div>
                  <div className="tt">{dungeon.name}</div>
                  <div className="sub">{DUNGEON_SEEDS.find((seed) => seed.id === dungeon.id)?.desc}</div>
                </div>
                <div className="odds">
                  <div className="k">预计成功率</div>
                  <div className={'v' + (party.length > 0 && chance < 0.4 ? ' bad' : '')}>
                    {party.length === 0 ? '—' : Math.round(chance * 100) + '%'}
                  </div>
                </div>
              </div>

              <div className="dungeon-facts">
                <KV k="秘境阶数" v={dungeon.tier + ' 阶'} />
                <KV k="难度" v={fmtInt(preview.difficulty)} />
                <KV
                  k="距离"
                  v={
                    !Number.isFinite(preview.cost)
                      ? '无路可达'
                      : preview.distance + ' 格 / 代价 ' + Math.round(preview.cost) + '（上限 ' + DUNGEON_RANGE + '）'
                  }
                />
                <KV
                  k="状态"
                  v={preview.reason ?? '可闯'}
                  tone={preview.reason ? 'down' : 'up'}
                />
                <KV k="已通关" v={dungeon.clears + ' 次'} />
                <KV k="队伍战力" v={fmtInt(power)} tone="gold" />
              </div>

              <Section title="编队" note={picked.length + ' / ' + DUNGEON_MAX_PARTY}>
                {available.length === 0 && party.length === 0 ? (
                  <Empty>城中没有可出行的弟子（受伤或本回合已出行）</Empty>
                ) : null}
                <div className="attack-units">
                  {available.map((character) => (
                    <label className={'unit-pick' + (picked.includes(character.id) ? ' on' : '')} key={character.id}>
                      <input
                        type="checkbox"
                        checked={picked.includes(character.id)}
                        onChange={() => toggle(character.id)}
                      />
                      <span>{character.name}</span>
                      <span className="num" style={{ marginLeft: 'auto' }}>
                        {fmtInt(charPower(game, character))}
                      </span>
                    </label>
                  ))}
                </div>
                {party.length > 0 ? (
                  <div className="tags" style={{ marginTop: 8 }}>
                    {party.map((character) => (
                      <Tag key={character.id} tone="gold">
                        {character.name} · {realmLabel(character.realm, character.stage)}
                      </Tag>
                    ))}
                  </div>
                ) : null}
              </Section>

              {result ? (
                <div className={'dungeon-result' + (result.success ? '' : ' bad')}>
                  <b>{result.success ? '得手' : '失利'}</b>
                  {result.message}
                </div>
              ) : null}

              <div className="evfoot" style={{ padding: '8px 0 0' }}>
                <button type="button" className="bigbtn ghost" onClick={closeModal}>
                  返回
                </button>
                <button
                  type="button"
                  className="bigbtn gold"
                  disabled={!canGo}
                  onClick={() => {
                    const outcome = dispatchWithResult({
                      kind: 'explore',
                      cityId,
                      dungeonId,
                      charIds: picked,
                    })
                    if (outcome.ok) {
                      setResult({
                        ok: true,
                        error: null,
                        success: !outcome.messages.join('；').includes('失利'),
                        message: outcome.messages.join('；'),
                        materialId: null,
                        materialTier: 0,
                        materialAmount: 0,
                        stone: 0,
                        expGain: 0,
                        itemId: null,
                        chance,
                      })
                    } else {
                      setResult(null)
                    }
                  }}
                >
                  出发（{party.length === 0 ? '未编队' : Math.round(chance * 100) + '%'}）
                </button>
              </div>
              <div style={{ fontSize: 10, color: 'var(--muted)', lineHeight: 1.8 }}>
                成功：获得高階材料、灵石与修为，可能直接带出成品；失败：参战弟子重伤 2 回合、忠诚 -3。
                每次出行后秘境冷却 3 回合，同一名弟子每回合只能出行一次。
              </div>
            </>
          ) : (
            <Empty>秘境不存在</Empty>
          )}
        </div>
      </div>
    </Sheet>
  )
}

