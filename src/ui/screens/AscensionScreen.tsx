/** 白日飞升：渡劫圆满弟子的闭关仪式 */
import { useGameStore } from '../../store/gameStore'
import { ascensionPreview, charPower } from '../../core/selectors'
import { fmtInt } from '../../core/format'
import { realmLabel, stageExpNeed } from '../../core/data/realms'
import { KV, Section, Tag } from '../components/Basics'
import { Btn, Sheet } from '../components/Controls'

export function AscensionScreen({ charId }: { charId: string }) {
  const game = useGameStore((state) => state.game)
  const closeModal = useGameStore((state) => state.closeModal)
  const dispatchWithResult = useGameStore((state) => state.dispatchWithResult)
  const character = game.characters[charId]
  if (!character) return null
  const preview = ascensionPreview(game, character)
  const ascension = game.ritual.ascension
  const activeHere = ascension.charId === character.id
  const faction = character.factionId ? game.factions[character.factionId] : null

  const start = () => {
    const result = dispatchWithResult({ kind: 'ascend', charId: character.id })
    if (result.ok) closeModal()
  }

  return (
    <Sheet
      title="白日飞升"
      subtitle={character.name + ' · ' + realmLabel(character.realm, character.stage)}
      onClose={closeModal}
      className="ascension"
    >
      <div className="ascension-body">
        <div className="ascension-hero">
          <div className="tt">{activeHere ? '天门已开' : '渡劫圆满 · 可试飞升'}</div>
          <div className="desc">
            飞升不是又一次突破，而是把整座宗门的资源押在一人身上。闭关 3 回合，每回合有 25% 概率遭天劫；
            破关之日，青玄宗将不再受六朝兵戈所困。
          </div>
        </div>

        <Section title="仪式条件">
          <KV k="境界" v={realmLabel(character.realm, character.stage)} tone={character.realm >= 9 && character.stage >= 2 ? 'gold' : 'down'} />
          <KV k="修为" v={fmtInt(character.exp) + ' / ' + fmtInt(stageExpNeed(9, 2))} />
          <KV k="灵石" v={fmtInt(preview.stoneCost) + (faction ? '（现有 ' + fmtInt(faction.resources.stone) + '）' : '')} />
          <KV
            k={preview.materialTier + ' 阶材料'}
            v={preview.materialHave + ' / ' + preview.materialCount}
            tone={preview.materialHave >= preview.materialCount ? 'up' : 'down'}
          />
          <KV k="声望" v={preview.reputation + ' / 60'} tone={preview.reputation >= 60 ? 'up' : 'down'} />
          <KV k="战力" v={fmtInt(charPower(game, character))} />
          <div className="tags" style={{ marginTop: 8 }}>
            <Tag tone="gold">闭关 {preview.turns} 回合</Tag>
            <Tag tone="red">天劫概率 {Math.round(preview.tribulationChance * 100)}% / 回合</Tag>
            <Tag>仪式期间不可再突破</Tag>
          </div>
        </Section>

        {activeHere ? (
          <Section title="闭关进度">
            <KV k="剩余" v={Math.max(0, ascension.completeTurn - game.turn) + ' 回合'} tone="gold" />
            <KV k="天劫次数" v={ascension.tribulations} />
            <div className="sect-rules">仪式将在回合结算时推进；破关后自动判胜。若施法者陨落或离宗，仪式中断。</div>
          </Section>
        ) : null}

        {!activeHere && preview.blocked ? <div className="covert-reason">{preview.blocked}</div> : null}
        {!activeHere && ascension.charId && ascension.charId !== character.id ? (
          <div className="covert-reason">已有同门正在飞升，需等待其出关或中断。</div>
        ) : null}

        <div className="sect-actions" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
          <Btn tone="dim" onClick={closeModal}>
            关闭
          </Btn>
          <Btn tone="gold" disabled={activeHere || !!preview.blocked} onClick={start}>
            {activeHere ? '闭关中' : '开始飞升'}
          </Btn>
        </div>
      </div>
    </Sheet>
  )
}
