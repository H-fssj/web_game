/** 突破 / 渡劫确认：对应效果图 04_event */
import { useState } from 'react'
import { useGameStore } from '../../store/gameStore'
import { breakthroughPreview, cultivationPreview, findGuardian } from '../../core/selectors'
import { realmLabel } from '../../core/data/realms'
import { fmtInt, fmtPct } from '../../core/format'
import { Btn, Sheet } from '../components/Controls'

interface Outcome {
  success: boolean
  died: boolean
  message: string
}

export function BreakthroughScreen({ charId }: { charId: string }) {
  const game = useGameStore((state) => state.game)
  const dispatch = useGameStore((state) => state.dispatch)
  const closeModal = useGameStore((state) => state.closeModal)
  const [outcome, setOutcome] = useState<Outcome | null>(null)

  const character = game.characters[charId]
  if (!character) return null

  const faction = character.factionId ? game.factions[character.factionId] : null
  const preview = breakthroughPreview(game, character)
  const cultivation = cultivationPreview(game, character)
  const guardian = findGuardian(game, character)
  const city = character.location.kind === 'city' ? game.cities[character.location.cityId] : null
  const tribulation = preview.tribulation
  const blocked = preview.blocked

  const confirm = () => {
    const before = { realm: character.realm, stage: character.stage }
    if (!dispatch({ kind: 'breakthrough', charId })) return
    const after = useGameStore.getState().game
    const next = after.characters[charId]
    if (!next) {
      setOutcome({ success: false, died: true, message: '天雷落下，道躯俱灭。' })
      return
    }
    if (next.realm > before.realm || next.stage > before.stage) {
      setOutcome({ success: true, died: false, message: '破境成功，踏入' + realmLabel(next.realm, next.stage) + '。' })
      return
    }
    setOutcome({ success: false, died: false, message: '关隘未破，修为倒退，需静养再图。' })
  }

  return (
    <Sheet
      title={outcome ? (outcome.success ? '破境' : outcome.died ? '道陨' : '关隘未破') : tribulation ? '天劫将至' : '闭关破境'}
      subtitle={
        realmLabel(character.realm, character.stage) +
        ' → ' +
        preview.targetLabel +
        (city ? ' · ' + city.name : '') +
        ' · 第 ' +
        game.turn +
        ' 年'
      }
      onClose={closeModal}
      className={'event' + (outcome ? ' tall' : '')}
    >
      {outcome ? (
        <div className="evbody">
          <div className="evresult">
            <div className={'big' + (outcome.success ? '' : ' fail')}>{outcome.success ? '成' : outcome.died ? '陨' : '败'}</div>
            <div className="desc">
              {character.name} · {outcome.message}
              <br />
              {outcome.died ? '其名将刻于宗门碑上。' : outcome.success ? '寿元与战力皆已提升。' : '修为 -30%，需静养。'}
            </div>
            <Btn tone="gold" onClick={closeModal}>
              确定
            </Btn>
          </div>
        </div>
      ) : (
        <>
          <div className="evbody">
            <div className="ratebox">
              <div className="k">成 功 率</div>
              <div className="v">{Math.round(preview.chance * 100)}%</div>
              <div className="d">
                {preview.factors
                  .filter((factor) => factor.label !== '基础成功率' && factor.value !== 0)
                  .slice(0, 4)
                  .map((factor) => factor.label + ' ' + (factor.value > 0 ? '+' : '') + factor.value + '%')
                  .join(' · ')}
              </div>
            </div>

            <p className="evtext">
              {tribulation ? (
                <>
                  {realmLabel(character.realm, character.stage)}已成，{preview.targetLabel}将凝。三道天雷已压至
                  <em>{city ? city.name : '荒野'}</em>上空，云层翻涌如墨。
                  <br />
                  {guardian ? (
                    <>
                      护城大阵全开，<em>{guardian.name}</em>立于阵眼为你护法。
                    </>
                  ) : (
                    <>护城大阵全开，却无人护法，只能独渡。</>
                  )}
                  <br />
                  <br />
                  渡劫期间你无法移动，战力降至三成。若此时遭敌对势力袭击，护法可替你挡下第一击。
                </>
              ) : (
                <>
                  <em>{character.name}</em>闭关静室，周天运转。
                  <br />
                  {city ? city.name : '荒野'}的灵气缓缓汇入经脉，关隘已在眼前，只差最后一口气。
                  <br />
                  <br />
                  小阶突破不会伤及性命，失败后修为倒退，需再养一两年。
                </>
              )}
            </p>

            <div className="costrow">
              <div className="cost">
                <div className="k">修为</div>
                <div className="v" style={{ color: cultivation.progress >= 1 ? 'var(--jade)' : 'var(--danger)' }}>
                  {fmtPct(cultivation.progress)}
                </div>
                <div className="s">
                  {fmtInt(cultivation.exp)} / {fmtInt(cultivation.need)}
                </div>
              </div>
              <div className="cost">
                <div className="k">材料</div>
                <div
                  className="v"
                  style={{ color: preview.materialHave >= preview.materialCount ? 'var(--jade)' : 'var(--danger)' }}
                >
                  {preview.materialCount === 0 ? '无需' : preview.materialHave + ' / ' + preview.materialCount}
                </div>
                <div className="s">{preview.materialCount === 0 ? '小阶突破不耗材料' : preview.materialTier + ' 阶材料 · 矿脉可产'}</div>
              </div>
              <div className="cost">
                <div className="k">灵石</div>
                <div className="v">{fmtInt(preview.stoneCost)}</div>
                <div className="s">现有 {fmtInt(faction ? faction.resources.stone : 0)}</div>
              </div>
              <div className="cost">
                <div className="k">寿元 / 天雷</div>
                <div className="v">{tribulation ? '-20 年 · 3 道' : '—'}</div>
                <div className="s">{tribulation ? '每道各判定一次' : '小阶突破'}</div>
              </div>
            </div>

            <div className="warn">
              {tribulation
                ? '渡劫失败：50% 身死道消，50% 修为跌落并重伤三回合。若在脆弱期内被低三阶修士刺杀，直接死亡。'
                : '突破失败：修为 -30%，受伤 1 回合，10% 概率折寿五十年。'}
            </div>
          </div>
          <div className="evfoot">
            <button type="button" className="bigbtn ghost" onClick={closeModal}>
              再等一回合
            </button>
            <button type="button" className="bigbtn gold" disabled={!!blocked} title={blocked ?? ''} onClick={confirm}>
              {tribulation ? '开始渡劫' : '开始突破'}
            </button>
          </div>
        </>
      )}
    </Sheet>
  )
}
