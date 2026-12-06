/** 宗门权斗面板：三派影响力、掌门权威、逼宫处置与安抚 / 清洗 / 擢升 */
import { useState } from 'react'
import { useGameStore } from '../../store/gameStore'
import { fmtInt } from '../../core/format'
import { activeSectPolicy, sectPoliticsView } from '../../core/selectors'
import {
  SECT_APPEASE_REPUTATION,
  SECT_APPEASE_STONE,
  SECT_COUP_AUTHORITY,
  SECT_COUP_INFLUENCE,
  SECT_PROMOTE_STONE,
  SECT_PURGE_REPUTATION,
} from '../../core/data/sects'
import { SECT_POLICIES, SECT_POLICY_KEYS } from '../../core/data/policies'
import { storylineView } from '../../core/sim/storylines'
import { Bar, KV, Section, Tag } from '../components/Basics'
import { Btn, Sheet } from '../components/Controls'

export function SectScreen() {
  const game = useGameStore((state) => state.game)
  const closeModal = useGameStore((state) => state.closeModal)
  const dispatchWithResult = useGameStore((state) => state.dispatchWithResult)
  const view = sectPoliticsView(game, game.playerId)
  const faction = game.factions[game.playerId]
  const policy = activeSectPolicy(game, game.playerId)
  const storyline = storylineView(game, game.playerId)
  const [note, setNote] = useState<string | null>(null)

  const act = (command: Parameters<typeof dispatchWithResult>[0]) => {
    const result = dispatchWithResult(command)
    setNote(result.ok ? result.messages.join('；') : result.error)
  }

  return (
    <Sheet
      title="宗门权斗"
      subtitle={'掌门权威 ' + Math.round(view.authority) + ' · 动荡 ' + Math.round(view.unrest)}
      onClose={closeModal}
      className="sect"
    >
      <div className="sect-body">
        <div className="sect-top">
          <div className="sect-stats">
            <KV k="掌门权威" v={Math.round(view.authority) + ' / 100'} tone={view.authority < 45 ? 'down' : 'up'} />
            <KV k="宗门动荡" v={Math.round(view.unrest) + ' / 100'} tone={view.unrest > 50 ? 'down' : undefined} />
            <KV k="灵石" v={fmtInt(faction.resources.stone)} />
            <KV k="声望" v={fmtInt(faction.resources.reputation)} />
            <KV
              k="当权派系"
              v={view.dominant ? view.cliques.find((clique) => clique.key === view.dominant)?.name ?? '均衡' : '均衡'}
              tone={view.dominant ? 'gold' : undefined}
            />
          </div>
          <div className="sect-bonus">
            {view.dominant ? (
              <>
                <div className="nm">{view.cliques[0]?.name}当权</div>
                <div className="desc">
                  战力 +{Math.round(view.bonuses.powerPct * 100)}% · 修炼 +{Math.round(view.bonuses.cultPct * 100)}% · 忠诚 +
                  {view.bonuses.loyaltyPerYear}/年
                </div>
              </>
            ) : (
              <div className="desc">三派均衡，暂无当权加成。某派影响力达到 50% 后开始生效。</div>
            )}
            <div className="desc">
              逼宫条件：某派影响力 ≥{SECT_COUP_INFLUENCE}%，权威 &lt;{SECT_COUP_AUTHORITY}，动荡 ≥25。
            </div>
          </div>
        </div>

        {view.coup ? (
          <div className="coup-banner">
            <div className="tt">
              {view.coup.name}逼宫 · 第 {view.coup.deadlineTurn} 回合前答复
            </div>
            <div className="dd">{view.coup.demand}</div>
            <div className="sect-actions">
              <Btn size="sm" tone="dim" onClick={() => act({ kind: 'resolveCoup', choice: 'yield' })}>
                妥协：库房 -15%、全城忠诚 -5
              </Btn>
              <Btn
                size="sm"
                tone="gold"
                title="成功率取决于权威与忠于掌门的战力；失败可能丢城"
                onClick={() => act({ kind: 'resolveCoup', choice: 'suppress' })}
              >
                镇压：成败在此一举
              </Btn>
              <Btn size="sm" tone="dim" title="直接终局：被废" onClick={() => act({ kind: 'resolveCoup', choice: 'abdicate' })}>
                退位
              </Btn>
            </div>
          </div>
        ) : null}

        {storyline ? (
          <div className="storyline-banner">
            <div className="tt">
              人物线 · {storyline.name} · {storyline.title}（{storyline.stageIndex + 1}/{storyline.stageCount}）
            </div>
            <div className="dd">{storyline.text}</div>
            <div className="sect-actions">
              {storyline.choices.map((choice) => (
                <Btn
                  key={choice.key}
                  size="sm"
                  tone={choice.key === storyline.choices[0]?.key ? 'gold' : 'dim'}
                  title={choice.detail}
                  onClick={() => act({ kind: 'resolveStoryline', choice: choice.key })}
                >
                  {choice.label}
                </Btn>
              ))}
            </div>
          </div>
        ) : null}

        <Section title="国策" note={policy ? policy.name + ' · 剩余 ' + Math.max(0, (faction.politics.policyUntilTurn ?? 0) - game.turn) + ' 回合' : '未颁布'}>
          <div className="policy-grid">
            {SECT_POLICY_KEYS.map((key) => {
              const def = SECT_POLICIES[key]
              const active = policy?.key === key
              const affordable =
                faction.resources.stone >= def.costStone && faction.resources.reputation >= def.costReputation
              return (
                <div className={'policy-card' + (active ? ' on' : '')} key={key}>
                  <div className="policy-head">
                    <span className="glyph" style={{ color: def.color, borderColor: def.color }}>
                      {def.glyph}
                    </span>
                    <b>{def.name}</b>
                    <Tag tone={active ? 'gold' : undefined}>{active ? '施行中' : def.duration + ' 回合'}</Tag>
                  </div>
                  <div className="policy-effect">{def.effectText}</div>
                  <div className="policy-desc">{def.desc}</div>
                  <div className="policy-cost">
                    {def.costStone} 灵石 · {def.costReputation} 声望
                  </div>
                  <Btn
                    size="sm"
                    tone={active ? 'dim' : 'gold'}
                    disabled={active || !!view.coup || !affordable}
                    title={
                      view.coup
                        ? '逼宫期间无法颁布国策'
                        : active
                          ? '国策正在施行'
                          : !affordable
                            ? '灵石或声望不足'
                            : '颁布 ' + def.duration + ' 回合，可提前改弦更张但需重付'
                    }
                    onClick={() => act({ kind: 'setSectPolicy', policy: key })}
                  >
                    {active ? '施行中' : '颁布'}
                  </Btn>
                </div>
              )
            })}
          </div>
        </Section>

        <Section title="三派">
          {view.cliques.map((clique) => (
            <div className="clique-card" key={clique.key}>
              <div className="clique-head">
                <span className="glyph" style={{ color: clique.color, borderColor: clique.color }}>
                  {clique.glyph}
                </span>
                <b>{clique.name}</b>
                <Tag tone={clique.key === view.dominant && clique.influence >= 50 ? 'gold' : undefined}>
                  影响 {Math.round(clique.influence)}%
                </Tag>
                <span className="meta">
                  {clique.members} 人 · 战力 {fmtInt(clique.power)}
                </span>
              </div>
              <Bar value={clique.influence / 100} tone={clique.influence >= 50 ? 'gold' : ''} />
              <div className="clique-note">{clique.agenda}</div>
              <div className="clique-bonus">
                当权后加成：战力 +{Math.round(clique.bonus.powerPct * 100)}% · 修炼 +{Math.round(clique.bonus.cultPct * 100)}% · 忠诚 +
                {clique.bonus.loyaltyPerYear}/年
              </div>
              <div className="sect-actions">
                <Btn
                  size="sm"
                  disabled={!!view.coup || faction.resources.stone < SECT_APPEASE_STONE}
                  title={view.coup ? '逼宫期间无法安抚' : '花费 ' + SECT_APPEASE_STONE + ' 灵石与 ' + SECT_APPEASE_REPUTATION + ' 声望，降低该派影响并安抚成员'}
                  onClick={() => act({ kind: 'sectAppease', clique: clique.key })}
                >
                  安抚（{SECT_APPEASE_STONE} 灵石）
                </Btn>
                <Btn
                  size="sm"
                  disabled={!!view.coup || faction.resources.stone < SECT_PROMOTE_STONE}
                  title="花费灵石擢升该派最忠诚的成员，提升影响但换取忠诚"
                  onClick={() => act({ kind: 'sectPromote', clique: clique.key })}
                >
                  擢升（{SECT_PROMOTE_STONE} 灵石）
                </Btn>
                <Btn
                  size="sm"
                  tone="dim"
                  disabled={!!view.coup || faction.resources.reputation < SECT_PURGE_REPUTATION}
                  title="逐出该派最不忠的成员，大幅降低影响；会提高动荡并让所有修士忠诚 -2"
                  onClick={() => act({ kind: 'sectPurge', clique: clique.key })}
                >
                  清洗（-{SECT_PURGE_REPUTATION} 声望）
                </Btn>
              </div>
            </div>
          ))}
        </Section>

        <Section title="规则">
          <div className="sect-rules">
            影响力每回合向成员战力占比靠拢；掌门权威随平均忠诚与动荡漂移。某派独大且权威低落会逼宫。
            安抚降影响、擢升加影响、清洗大幅降影响但会逐出成员；逼宫时只能妥协、镇压或退位。
            镇压失败可能丢一座非都城；退位直接终局。权斗不是纯惩罚：当权派系会给全宗加成。
          </div>
        </Section>

        {note ? <div className="craft-note">{note}</div> : null}
        <div className="sect-actions" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
          <Btn tone="dim" onClick={closeModal}>
            关闭
          </Btn>
        </div>
      </div>
    </Sheet>
  )
}
