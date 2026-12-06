/** 军团指令：逐格行军进度、截击姿态、改道与附近敌军 */
import { useState } from 'react'
import { useGameStore } from '../../store/gameStore'
import { legionEta, legionPathIndex, legionPosition } from '../../core/sim/movement'
import { legionPower } from '../../core/selectors'
import { legionSupplyView, RAID_RANGE } from '../../core/sim/supply'
import { isAtWar, areAllied } from '../../core/diplomacy'
import { hexDistance } from '../../core/hex'
import { fmtInt } from '../../core/format'
import { Bar, KV, Section, Tag } from '../components/Basics'
import { Btn, Sheet } from '../components/Controls'

function supplyStatusName(status: string): string {
  if (status === 'secure') return '补给充足'
  if (status === 'strained') return '补给紧张'
  if (status === 'cut') return '粮道被截'
  return '断粮'
}

export function LegionScreen({ legionId }: { legionId?: string }) {
  const game = useGameStore((state) => state.game)
  const closeModal = useGameStore((state) => state.closeModal)
  const dispatchWithResult = useGameStore((state) => state.dispatchWithResult)
  const legions = Object.values(game.legions)
    .filter((legion) => legion.factionId === game.playerId)
    .sort((a, b) => a.id.localeCompare(b.id))
  const [selectedId, setSelectedId] = useState<string>(() => legionId ?? legions[0]?.id ?? '')
  const [target, setTarget] = useState('')
  const [note, setNote] = useState<string | null>(null)
  const legion = game.legions[selectedId] ?? legions[0] ?? null
  if (!legion) {
    return (
      <Sheet title="军团" subtitle="本宗没有在途军团" onClose={closeModal} className="legion">
        <div className="legion-body">
          <div className="sect-rules">派出一支军团后，可在这里查看逐格行军进度、切换截击姿态或改道。</div>
          <div className="sect-actions" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
            <Btn tone="dim" onClick={closeModal}>关闭</Btn>
          </div>
        </div>
      </Sheet>
    )
  }
  const position = legionPosition(game, legion)
  const supply = legionSupplyView(game, legion)
  const index = legionPathIndex(legion)
  const progress = legion.path.length > 1 ? index / (legion.path.length - 1) : 1
  const nearby = Object.values(game.legions)
    .filter((other) => other.factionId !== game.playerId)
    .filter((other) => isAtWar(game, game.playerId, other.factionId) && !areAllied(game, game.playerId, other.factionId))
    .map((other) => ({ other, distance: hexDistance(position, legionPosition(game, other)) }))
    .filter((entry) => entry.distance <= 4)
    .sort((a, b) => a.distance - b.distance)
  const targets = Object.values(game.cities).filter((city) => {
    if (city.id === legion.targetCityId) return false
    if (city.owner === game.playerId) return true
    if (!city.owner) return false
    return isAtWar(game, game.playerId, city.owner) && !areAllied(game, game.playerId, city.owner)
  })

  const act = (command: Parameters<typeof dispatchWithResult>[0]) => {
    const result = dispatchWithResult(command)
    setNote(result.ok ? result.messages.join('；') : result.error)
  }

  return (
    <Sheet
      title="军团指令"
      subtitle={'第 ' + game.turn + ' 回合 · 在途 ' + legions.length + ' 支'}
      onClose={closeModal}
      className="legion"
    >
      <div className="legion-body">
        <div className="legion-list">
          {legions.map((entry) => (
            <button
              type="button"
              key={entry.id}
              className={'target-row' + (entry.id === legion.id ? ' on' : '')}
              onClick={() => {
                setSelectedId(entry.id)
                setTarget('')
                setNote(null)
              }}
            >
              <span className="nm">{'军团 → ' + (game.cities[entry.targetCityId]?.name ?? '')}</span>
              <span className="own">{entry.stance === 'intercept' ? '截击' : '行军'}</span>
              <span className="pw">
                {legionPathIndex(entry) + 1}/{Math.max(1, entry.path.length)} 格 · {fmtInt(legionPower(game, entry))} 战力
              </span>
            </button>
          ))}
        </div>

        <div className="legion-detail">
          <div className="legion-stats">
            <KV k="目标" v={game.cities[legion.targetCityId]?.name ?? '—'} />
            <KV k="位置" v={position.c + ',' + position.r} />
            <KV k="剩余" v={Math.max(1, legionEta(game, legion) - game.turn) + ' 回合'} tone="gold" />
            <KV k="姿态" v={legion.stance === 'intercept' ? '主动截击' : '直奔目标'} />
            <KV k="修士" v={legion.charIds.length + ' 名'} />
            <KV k="凡兵" v={fmtInt(legion.militia)} />
            <KV k="补给" v={Math.round(supply.supply) + ' / ' + supply.max + ' · ' + supplyStatusName(supply.status)} tone={supply.status === 'secure' ? 'up' : 'down'} />
            <KV k="补给城" v={supply.sourceCityName + (supply.distance < 999 ? ' · ' + supply.distance + ' 格' : '')} />
          </div>
          <Bar value={progress} tone="gold" />
          <Bar value={supply.supply / supply.max} tone={supply.status === 'secure' ? 'gold' : 'red'} />
          <div className="legion-pathnote">
            每回合 6 点移动力，按地形逐格推进；进入沼泽 / 荒漠 / 火山 / 雪原会即时损兵。
            截击姿态会在 3 格内锁定敌军军团，靠拢后自动打野战；截粮姿态会袭击 4 格内敌军补给线。
          </div>
          <div className={'supply-banner ' + supply.status}>
            <b>{supplyStatusName(supply.status)}</b>
            <span>
              补给每回合 {supply.drain >= 0 ? '+' : ''}
              {Math.round(supply.drain)}；
              {supply.cutBy.length > 0
                ? '粮道被 ' + supply.cutBy.map((entry) => game.factions[entry.factionId]?.name ?? '敌军').join('、') + ' 截断！'
                : supply.sourceCityId
                  ? '粮道畅通。'
                  : '没有本宗城池可供补给。'}
              {supply.techniqueReduction > 0 ? ' 功法减耗 ' + Math.round(supply.techniqueReduction * 100) + '%。' : ''}
            </span>
          </div>

          <Section title="附近敌军">
            {nearby.length === 0 ? <div className="sect-rules">4 格内没有交战方军团。</div> : null}
            {nearby.map((entry) => (
              <div className="faction-row" key={entry.other.id}>
                <span className="flag" style={{ background: game.factions[entry.other.factionId]?.color ?? '#888' }} />
                <b>{game.factions[entry.other.factionId]?.name ?? '敌军'}</b>
                <span>{entry.distance} 格 · 战力 {fmtInt(legionPower(game, entry.other))}</span>
                {entry.distance <= RAID_RANGE ? (
                  <Btn
                    size="sm"
                    tone="dim"
                    title="截断其粮道：敌军补给 −24"
                    onClick={() => act({ kind: 'raidSupply', legionId: legion.id, targetLegionId: entry.other.id })}
                  >
                    截粮
                  </Btn>
                ) : null}
              </div>
            ))}
          </Section>

          <Section title="军团命令">
            <div className="sect-actions">
              <Btn
                size="sm"
                tone={legion.stance === 'march' ? 'gold' : 'dim'}
                onClick={() => act({ kind: 'setLegionStance', legionId: legion.id, stance: 'march' })}
              >
                直奔目标
              </Btn>
              <Btn
                size="sm"
                tone={legion.stance === 'intercept' ? 'gold' : 'dim'}
                onClick={() => act({ kind: 'setLegionStance', legionId: legion.id, stance: 'intercept' })}
              >
                主动截击
              </Btn>
              <Btn
                size="sm"
                tone={legion.stance === 'raid' ? 'gold' : 'dim'}
                title="自动袭击 4 格内敌军补给线；相邻敌军会被断粮"
                onClick={() => act({ kind: 'setLegionStance', legionId: legion.id, stance: 'raid' })}
              >
                截粮道
              </Btn>
            </div>
            <div className="legion-redirect">
              <select value={target} onChange={(event) => setTarget(event.target.value)}>
                <option value="">选择改道目标</option>
                {targets.map((city) => (
                  <option key={city.id} value={city.id}>
                    {city.name}{city.owner ? '（' + (game.factions[city.owner]?.name ?? '') + '）' : ''}
                  </option>
                ))}
              </select>
              <Btn
                size="sm"
                tone="dim"
                disabled={!target}
                onClick={() => {
                  if (target) act({ kind: 'redirectLegion', legionId: legion.id, toCityId: target })
                }}
              >
                改道
              </Btn>
            </div>
          </Section>

          <Section title="编队">
            {legion.charIds.map((id) => {
              const character = game.characters[id]
              if (!character) return null
              return (
                <div className="faction-row" key={id}>
                  <span className="flag" style={{ background: game.factions[character.factionId ?? '']?.color ?? '#888' }} />
                  <b>{character.name}</b>
                  <span>战力 {fmtInt(legionPower(game, legion))} · 随军</span>
                </div>
              )
            })}
            {legion.charIds.length === 0 ? <Tag tone="dim">仅凡兵</Tag> : null}
          </Section>

          {note ? <div className="craft-note">{note}</div> : null}
          <div className="sect-actions" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
            <Btn tone="dim" onClick={closeModal}>关闭</Btn>
          </div>
        </div>
      </div>
    </Sheet>
  )
}
