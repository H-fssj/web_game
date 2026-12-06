/** 出征面板：选目标、编队、看胜算 */
import { useEffect, useRef, useState } from 'react'
import { useGameStore } from '../../store/gameStore'
import { charPower, cityDefensePower, factionName } from '../../core/selectors'
import { areAllied, isAtWar } from '../../core/diplomacy'
import { cityIntelLevel, hasCityDetailIntel } from '../../core/fog'
import { charactersInCity } from '../../core/state'
import { travelTurns } from '../../core/sim/movement'
import { hexDistance } from '../../core/hex'
import { fmtInt } from '../../core/format'
import { Empty } from '../components/Basics'
import { Sheet } from '../components/Controls'

export function AttackScreen({ fromCityId, initialTargetId }: { fromCityId: string; initialTargetId?: string }) {
  const game = useGameStore((state) => state.game)
  const dispatch = useGameStore((state) => state.dispatch)
  const closeModal = useGameStore((state) => state.closeModal)

  const from = game.cities[fromCityId]
  const garrison = from ? charactersInCity(game, from.id).sort((a, b) => charPower(game, b) - charPower(game, a)) : []
  const targets = from
    ? Object.values(game.cities)
        .filter(
          (city) =>
            city.owner !== game.playerId &&
            (!city.owner || (isAtWar(game, game.playerId, city.owner) && !areAllied(game, game.playerId, city.owner))) &&
            hasCityDetailIntel(cityIntelLevel(game, city)),
        )
        .map((city) => ({
          city,
          distance: hexDistance(from.hex, city.hex),
          defense: cityDefensePower(game, city),
          eta: travelTurns(game, from.id, city.id),
        }))
        .filter((target) => target.eta < 999)
        .sort((a, b) => a.distance - b.distance)
    : []

  const [charIds, setCharIds] = useState<string[]>(() => garrison.slice(1).map((character) => character.id))
  const [militia, setMilitia] = useState<number>(() => Math.floor((from?.garrison.militia ?? 0) * 0.6))
  const [targetId, setTargetId] = useState<string | null>(() => initialTargetId ?? targets[0]?.city.id ?? null)
  const targetListRef = useRef<HTMLDivElement>(null)

  // 目标列表自身滚动：从敌城点进来时目标可能排在列表下方，滚到可见处
  useEffect(() => {
    targetListRef.current?.querySelector<HTMLElement>('.target-row.on')?.scrollIntoView({ block: 'nearest' })
  }, [targetId])

  if (!from) return null

  const selectedTarget = targets.find((target) => target.city.id === targetId) ?? null
  const selectedChars = garrison.filter((character) => charIds.includes(character.id))
  const attackPower =
    militia / 100 + selectedChars.reduce((sum, character) => sum + charPower(game, character), 0)
  const chance = selectedTarget ? attackPower / Math.max(1, attackPower + selectedTarget.defense) : 0
  const canSend = !!selectedTarget && (selectedChars.length > 0 || militia >= 50)

  const toggle = (id: string) => {
    setCharIds((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]))
  }

  const send = () => {
    if (!selectedTarget) return
    const ok = dispatch({
      kind: 'sendLegion',
      fromCityId: from.id,
      toCityId: selectedTarget.city.id,
      charIds,
      militia,
    })
    if (ok) closeModal()
  }

  return (
    <Sheet title="出征" subtitle={from.name + ' · 可派 ' + garrison.length + ' 名修士'} onClose={closeModal} className="attack">
      <div className="attack-body">
        <h3 className="sub">
          选择目标
          {targets.length > 0 ? (
            <small style={{ marginLeft: 'auto' }}>可出征 {targets.length} 处</small>
          ) : null}
        </h3>
        {targets.length === 0 ? <Empty>四邻已尽归本宗</Empty> : null}
        <div className="target-list" ref={targetListRef}>
          {targets.map((target) => {
            const odds = attackPower / Math.max(1, attackPower + target.defense)
            return (
              <button
                type="button"
                key={target.city.id}
                className={'target-row' + (targetId === target.city.id ? ' on' : '')}
                onClick={() => setTargetId(target.city.id)}
              >
                <span className="nm">{target.city.name}</span>
                <span className="own">{factionName(game, target.city.owner)}</span>
                <span className="pw">
                  守军 {fmtInt(target.defense)} · {target.distance} 格 · {target.eta} 回合
                </span>
                <span className={'odds' + (odds < 0.5 ? ' bad' : '')}>{Math.round(odds * 100)}%</span>
              </button>
            )
          })}
        </div>

        <h3 className="sub" style={{ marginTop: 6 }}>
          编队
          <small>出征修士会卸任原官职</small>
          <small style={{ marginLeft: 'auto' }}>
            已选 {charIds.length} / {garrison.length}
          </small>
        </h3>
        {garrison.length === 0 ? <Empty>城中无修士</Empty> : null}
        <div className="attack-units">
          {garrison.map((character) => (
            <label key={character.id} className={'unit-pick' + (charIds.includes(character.id) ? ' on' : '')}>
              <input
                type="checkbox"
                checked={charIds.includes(character.id)}
                onChange={() => toggle(character.id)}
              />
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
          <span className="num">{militia} / {from.garrison.militia}</span>
        </div>

        <div className="attack-summary">
          <span>
            我军战力 <b>{fmtInt(attackPower)}</b>
          </span>
          <span>
            守军战力 <b>{selectedTarget ? fmtInt(selectedTarget.defense) : '—'}</b>
          </span>
          <span>
            胜算 <b style={{ color: chance >= 0.5 ? 'var(--jade)' : 'var(--danger)' }}>{selectedTarget ? Math.round(chance * 100) + '%' : '—'}</b>
          </span>
          <span>
            抵达 <b>{selectedTarget ? selectedTarget.eta + ' 回合后' : '—'}</b>
          </span>
        </div>

        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 'auto' }}>
          <button type="button" className="bigbtn ghost" onClick={closeModal}>
            取消
          </button>
          <button type="button" className="bigbtn gold" disabled={!canSend} onClick={send}>
            发兵
          </button>
        </div>
      </div>
    </Sheet>
  )
}
