/** 己方城池之间调兵：把修士与凡兵派去另一座本宗城池驻防。 */
import { useMemo, useState } from 'react'
import { useGameStore } from '../../store/gameStore'
import { charPower } from '../../core/selectors'
import { charactersInCity } from '../../core/state'
import { travelTurns } from '../../core/sim/movement'
import { fmtInt } from '../../core/format'
import { Empty } from '../components/Basics'
import { Sheet } from '../components/Controls'

export function ReinforceScreen({ fromCityId }: { fromCityId: string }) {
  const game = useGameStore((state) => state.game)
  const dispatch = useGameStore((state) => state.dispatch)
  const closeModal = useGameStore((state) => state.closeModal)
  const from = game.cities[fromCityId]
  const garrison = from ? charactersInCity(game, from.id).sort((a, b) => charPower(game, b) - charPower(game, a)) : []
  const targets = useMemo(
    () => Object.values(game.cities).filter((city) => city.owner === game.playerId && city.id !== fromCityId),
    [game, fromCityId],
  )
  const [targetId, setTargetId] = useState<string>(targets[0]?.id ?? '')
  const [charIds, setCharIds] = useState<string[]>(() => garrison.slice(1).map((character) => character.id))
  const [militia, setMilitia] = useState<number>(() => Math.floor((from?.garrison.militia ?? 0) * 0.3))

  if (!from) return null
  const target = game.cities[targetId]
  const selectedChars = garrison.filter((character) => charIds.includes(character.id))
  const eta = target ? travelTurns(game, from.id, target.id) : 999
  const canSend = !!target && (selectedChars.length > 0 || militia >= 50)

  const toggle = (id: string) => {
    setCharIds((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]))
  }

  const send = () => {
    if (!target) return
    const ok = dispatch({
      kind: 'sendReinforcement',
      fromCityId: from.id,
      toCityId: target.id,
      charIds,
      militia,
    })
    if (ok) closeModal()
  }

  return (
    <Sheet
      title="调兵 · 驰援"
      subtitle={from.name + ' · 可派 ' + garrison.length + ' 名修士'}
      onClose={closeModal}
      className="attack reinforce"
    >
      <div className="attack-body">
        <h3 className="sub">
          驰援目标
          <small style={{ marginLeft: 'auto' }}>只列本宗城池</small>
        </h3>
        {targets.length === 0 ? <Empty>本宗没有其它城池可驰援</Empty> : null}
        <div className="target-list">
          {targets.map((city) => (
            <button
              type="button"
              key={city.id}
              className={'target-row' + (targetId === city.id ? ' on' : '')}
              onClick={() => setTargetId(city.id)}
            >
              <span className="nm">{city.name}</span>
              <span className="own">{city.level} 级</span>
              <span className="pw">
                驻军 {fmtInt(city.garrison.militia)} 凡兵 · {travelTurns(game, from.id, city.id)} 回合
              </span>
              <span className="odds">驰援</span>
            </button>
          ))}
        </div>

        <h3 className="sub" style={{ marginTop: 6 }}>
          编队
          <small>调走的修士会卸任原官职</small>
          <small style={{ marginLeft: 'auto' }}>
            已选 {charIds.length} / {garrison.length}
          </small>
        </h3>
        {garrison.length === 0 ? <Empty>城中无修士</Empty> : null}
        <div className="attack-units">
          {garrison.map((character) => (
            <label key={character.id} className={'unit-pick' + (charIds.includes(character.id) ? ' on' : '')}>
              <input type="checkbox" checked={charIds.includes(character.id)} onChange={() => toggle(character.id)} />
              <span>{character.name}</span>
              <span className="num" style={{ marginLeft: 'auto', color: 'var(--gold)' }}>
                {fmtInt(charPower(game, character))}
              </span>
            </label>
          ))}
        </div>

        <div className="range-row">
          <span>凡兵</span>
          <input
            type="range"
            min={0}
            max={from.garrison.militia}
            step={20}
            value={militia}
            onChange={(event) => setMilitia(Number(event.target.value))}
          />
          <span className="num">
            {militia} / {from.garrison.militia}
          </span>
        </div>

        <div className="attack-summary">
          <span>
            目标驻军 <b>{target ? fmtInt(target.garrison.militia) : '—'}</b>
          </span>
          <span>
            随行修士 <b>{selectedChars.length}</b>
          </span>
          <span>
            抵达 <b>{target && eta < 999 ? eta + ' 回合后' : '无路可达'}</b>
          </span>
        </div>

        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 'auto' }}>
          <button type="button" className="bigbtn ghost" onClick={closeModal}>
            取消
          </button>
          <button type="button" className="bigbtn gold" disabled={!canSend || eta >= 999} onClick={send}>
            派往驰援
          </button>
        </div>
      </div>
    </Sheet>
  )
}
