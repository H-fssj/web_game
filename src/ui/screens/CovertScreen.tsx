/** 密战面板：刺杀 / 单挑，选本宗行动者与敌城目标。 */
import { useMemo, useState } from 'react'
import { useGameStore } from '../../store/gameStore'
import { charPower } from '../../core/selectors'
import { charactersInCity } from '../../core/state'
import { isAtWar } from '../../core/diplomacy'
import { cityIntelLevel, hasCityDetailIntel } from '../../core/fog'
import {
  assassinationPreview,
  duelPreview,
  type CovertKind,
} from '../../core/sim/covert'
import { ASSASSINATION_COST } from '../../core/data/victories'
import { realmLabel } from '../../core/data/realms'
import { fmtInt } from '../../core/format'
import { Empty, Tag } from '../components/Basics'
import { Sheet } from '../components/Controls'

const KIND_LABEL: Record<CovertKind, string> = { assassinate: '刺杀', duel: '单挑' }

export function CovertScreen({ cityId, targetCityId }: { cityId?: string; targetCityId?: string }) {
  const game = useGameStore((state) => state.game)
  const closeModal = useGameStore((state) => state.closeModal)
  const dispatchWithResult = useGameStore((state) => state.dispatchWithResult)
  const owned = useMemo(
    () => Object.values(game.cities).filter((city) => city.owner === game.playerId),
    [game],
  )
  const [fromCityId, setFromCityId] = useState<string>(
    cityId && game.cities[cityId]?.owner === game.playerId ? cityId : owned[0]?.id ?? '',
  )
  const from = game.cities[fromCityId]
  const garrison = from
    ? charactersInCity(game, from.id)
        .filter((character) => character.injuredUntilTurn <= game.turn && character.expeditionTurn < game.turn)
        .sort((a, b) => charPower(game, b) - charPower(game, a))
    : []
  const targets = useMemo(
    () =>
      Object.values(game.cities)
        .filter((city) => city.owner && isAtWar(game, game.playerId, city.owner))
        .filter((city) => hasCityDetailIntel(cityIntelLevel(game, city)))
        .sort((a, b) => Number(b.id === targetCityId) - Number(a.id === targetCityId) || a.name.localeCompare(b.name)),
    [game, targetCityId],
  )
  const [kind, setKind] = useState<CovertKind>('assassinate')
  const [targetId, setTargetId] = useState<string>(() => targetCityId ?? targets[0]?.id ?? '')
  const [actorId, setActorId] = useState<string>(() => garrison[0]?.id ?? '')
  const [targetCharId, setTargetCharId] = useState<string>('')
  const [note, setNote] = useState<string | null>(null)
  const targetCity = game.cities[targetId]
  const targetChars = targetCity ? charactersInCity(game, targetCity.id) : []
  const actor = game.characters[actorId]
  const target = targetCharId ? game.characters[targetCharId] : targetChars[0]
  const resolvedTargetId = target?.id ?? ''
  const preview =
    actor && target
      ? kind === 'assassinate'
        ? assassinationPreview(game, actor, target)
        : duelPreview(game, actor, target)
      : null
  const canAct = !!actor && !!target && !preview?.reason

  const act = () => {
    if (!actor || !target) return
    const result = dispatchWithResult(
      kind === 'assassinate'
        ? { kind: 'assassinate', fromCityId, assassinId: actor.id, targetCharId: target.id }
        : { kind: 'duel', fromCityId, championId: actor.id, targetCharId: target.id },
    )
    setNote(result.ok ? result.messages.join('；') : result.error)
    setTargetCharId('')
  }

  return (
    <Sheet
      title="密战"
      subtitle="刺杀 · 阵前单挑"
      onClose={closeModal}
      className="covert"
      headExtra={<span className="lv">{KIND_LABEL[kind]}</span>}
    >
      <div className="covert-body">
        <div className="covert-col">
          <h3 className="sub">一、出发城池</h3>
          <div className="dungeon-cities">
            {owned.map((city) => (
              <button
                type="button"
                key={city.id}
                className={'target-row' + (city.id === fromCityId ? ' on' : '')}
                onClick={() => {
                  setFromCityId(city.id)
                  setActorId('')
                  setNote(null)
                }}
              >
                <span className="nm">{city.name}</span>
                <span className="own">{city.level} 级</span>
                <span className="pw">驻军 {fmtInt(city.garrison.militia)}</span>
              </button>
            ))}
          </div>
          <h3 className="sub" style={{ marginTop: 16 }}>
            二、行动者
          </h3>
          {garrison.length === 0 ? <Empty>没有可出行的修士（受伤或本回合已出行）</Empty> : null}
          <div className="covert-actors">
            {garrison.map((character) => (
              <button
                type="button"
                key={character.id}
                className={'target-row' + (character.id === actorId ? ' on' : '')}
                onClick={() => setActorId(character.id)}
              >
                <span className="nm">{character.name}</span>
                <span className="own">{realmLabel(character.realm, character.stage)}</span>
                <span className="pw">战力 {fmtInt(charPower(game, character))}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="covert-col">
          <h3 className="sub">三、行动</h3>
          <div className="covert-tabs">
            {(['assassinate', 'duel'] as CovertKind[]).map((key) => (
              <button
                type="button"
                key={key}
                className={'btn sm ' + (kind === key ? 'gold on' : 'dim')}
                onClick={() => {
                  setKind(key)
                  setNote(null)
                }}
              >
                {KIND_LABEL[key]}
              </button>
            ))}
          </div>
          <div className="tags" style={{ margin: '8px 0' }}>
            <Tag tone="gold">刺杀费用 {ASSASSINATION_COST} 灵石</Tag>
            <Tag>单挑免费 · 败者阵亡</Tag>
            <Tag>需已宣战 + 详细情报</Tag>
          </div>
          <h3 className="sub">四、目标城池</h3>
          {targets.length === 0 ? <Empty>视野内没有可密战的敌城；先遣探或宣战</Empty> : null}
          <div className="covert-targets">
            {targets.map((city) => (
              <button
                type="button"
                key={city.id}
                className={'target-row' + (city.id === targetId ? ' on' : '')}
                onClick={() => {
                  setTargetId(city.id)
                  setTargetCharId('')
                  setNote(null)
                }}
              >
                <span className="nm">{city.name}</span>
                <span className="own">{cityIntelLevel(game, city) === 'stale' ? '旧报' : '实时'}</span>
                <span className="pw">{targetCity && city.id === targetId ? targetChars.length + ' 名修士' : ''}</span>
              </button>
            ))}
          </div>

          <h3 className="sub" style={{ marginTop: 12 }}>
            五、目标修士
          </h3>
          {targetChars.length === 0 ? <Empty>该城没有可锁定的修士</Empty> : null}
          <div className="covert-targets">
            {targetChars.map((character) => (
              <button
                type="button"
                key={character.id}
                className={'target-row' + (character.id === (resolvedTargetId || '') ? ' on' : '')}
                onClick={() => setTargetCharId(character.id)}
              >
                <span className="nm">{character.name}</span>
                <span className="own">{realmLabel(character.realm, character.stage)}</span>
                <span className="pw">战力 {fmtInt(charPower(game, character))}</span>
              </button>
            ))}
          </div>

          <div className="attack-summary" style={{ marginTop: 12 }}>
            <span>
              成功率 <b>{preview ? Math.round(preview.chance * 100) + '%' : '—'}</b>
            </span>
            <span>
              行动者 <b>{actor ? actor.name : '—'}</b>
            </span>
            <span>
              目标 <b>{target ? target.name : '—'}</b>
            </span>
          </div>
          {preview?.reason ? <div className="covert-reason">{preview.reason}</div> : null}
          {note ? <div className="craft-note">{note}</div> : null}
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 12 }}>
            <button type="button" className="bigbtn ghost" onClick={closeModal}>
              关闭
            </button>
            <button type="button" className="bigbtn gold" disabled={!canAct} onClick={act}>
              {kind === 'assassinate' ? '派出刺客' : '发起单挑'}
            </button>
          </div>
        </div>
      </div>
    </Sheet>
  )
}
