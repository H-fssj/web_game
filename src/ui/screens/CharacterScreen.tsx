/** 修士档案：对应效果图 03_char */
import { useGameStore } from '../../store/gameStore'
import type { GameState } from '../../core/types'
import { breakthroughPreview, charPower, cultivationPreview, findGuardian } from '../../core/selectors'
import { REALMS, realmLabel } from '../../core/data/realms'
import { COMPREHENSIONS, ROOTS, TRAITS } from '../../core/data/attributes'
import { charactersInCity } from '../../core/state'
import { fmtInt, fmtPct, fmtSignedPct } from '../../core/format'
import { Bar, Empty, KV, Section, Tag, UnitLine } from '../components/Basics'
import { Btn, Sheet } from '../components/Controls'
import { CharacterPortrait } from '../illustrations'

function roleLabel(game: GameState, charId: string, cityId: string | null): string | null {
  if (!cityId) return null
  const city = game.cities[cityId]
  if (!city) return null
  if (city.officials.mayor === charId) return '城主'
  if (city.officials.general === charId) return '主将'
  if (city.officials.sheriff === charId) return '治安官'
  return null
}

export function CharacterScreen({ charId }: { charId: string }) {
  const game = useGameStore((state) => state.game)
  const closeModal = useGameStore((state) => state.closeModal)
  const openModal = useGameStore((state) => state.openModal)
  const dispatch = useGameStore((state) => state.dispatch)

  const character = game.characters[charId]
  if (!character) return null

  const city = character.location.kind === 'city' ? game.cities[character.location.cityId] : null
  const cultivation = cultivationPreview(game, character)
  const breakthrough = breakthroughPreview(game, character)
  const guardian = findGuardian(game, character)
  const peers = city ? charactersInCity(game, city.id).filter((peer) => peer.id !== character.id) : []
  const role = roleLabel(game, charId, city ? city.id : null)
  const totalBonus = cultivation.sources.reduce((sum, source) => sum + source.pct, 0)
  const faction = character.factionId ? game.factions[character.factionId] : null
  const innerDemon = character.traits.includes('inner_demon')

  return (
    <Sheet
      title="修士档案"
      subtitle={
        (faction ? faction.name : '散修') +
        (city ? ' · ' + city.name : ' · 行军途中') +
        (role ? ' · ' + role : '')
      }
      onClose={closeModal}
      className="character"
    >
      <div className="charbody">
        <div className="char-left">
          <div className="portrait">
            <CharacterPortrait name={character.name} root={character.root} />
          </div>
          <div className="nm">{character.name}</div>
          <div className="ttl">{city ? city.name : '行军途中'}{role ? ' · ' + role : ''}</div>
          <div className="school">
            法修 · {ROOTS[character.root].name} · {COMPREHENSIONS[character.comprehension].name}
          </div>
          <div style={{ marginTop: 14, fontSize: 11, color: 'var(--muted)', lineHeight: 1.9, textAlign: 'center' }}>
            {character.bio}
          </div>

          <div style={{ marginTop: 16, width: '100%', borderTop: '1px solid rgba(255,255,255,.06)', paddingTop: 12 }}>
            <KV k="境界" v={realmLabel(character.realm, character.stage)} tone="gold" />
            <KV k="寿元" v={character.age + ' / ' + REALMS[character.realm].lifespan} />
            <KV k="忠诚" v={Math.round(character.loyalty) + ' / 120'} />
            <KV k="道心" v={character.traits.includes('sword_heart') ? '剑心通明' : character.traits.includes('dao_firm') ? '道心坚定' : '未定'} />
            <KV k="心魔" v={innerDemon ? '未除 · 突破 -8%' : '无'} tone={innerDemon ? 'down' : undefined} />
          </div>
        </div>

        <div className="char-main">
          <div className="char-col">
            <div className="realmbar">
              <span className="rn">{REALMS[character.realm].name}</span>
              <span className="rs">{['初期', '中期', '后期'][character.stage]}</span>
              <span className="exp">
                修为 {fmtInt(cultivation.exp)} / {fmtInt(cultivation.need)}
              </span>
            </div>
            <Bar value={cultivation.progress} />

            <div className="attrs">
              <div className="a">
                <div className="k">战力</div>
                <div className="v gold">{fmtInt(charPower(game, character))}</div>
              </div>
              <div className="a">
                <div className="k">寿元</div>
                <div className="v">
                  {character.age} / {REALMS[character.realm].lifespan}
                </div>
              </div>
              <div className="a">
                <div className="k">忠诚</div>
                <div className="v">{Math.round(character.loyalty)}</div>
              </div>
              <div className="a">
                <div className="k">悟性</div>
                <div className="v">{COMPREHENSIONS[character.comprehension].name}</div>
              </div>
              <div className="a">
                <div className="k">修炼加成</div>
                <div className="v gold">{fmtSignedPct(totalBonus, 0)}</div>
              </div>
              <div className="a">
                <div className="k">声望</div>
                <div className="v">{faction ? fmtInt(faction.resources.reputation) : 0}</div>
              </div>
            </div>

            <div style={{ marginTop: 16 }}>
              <h3 className="sub">词条</h3>
              <div className="tags">
                {character.traits.length === 0 ? <Tag tone="dim">无特殊词条</Tag> : null}
                {character.traits.map((key) => (
                  <Tag
                    key={key}
                    tone={TRAITS[key]?.kind === 'negative' ? 'red' : TRAITS[key]?.kind === 'positive' ? 'gold' : undefined}
                    title={TRAITS[key]?.desc}
                  >
                    {TRAITS[key]?.name ?? key}
                  </Tag>
                ))}
              </div>
            </div>

            <div className="breakbox">
              <div style={{ display: 'flex', alignItems: 'center', marginBottom: 8, gap: 12 }}>
                <span style={{ fontFamily: 'var(--font-title)', fontSize: 15, color: 'var(--gold)', letterSpacing: 3 }}>
                  {breakthrough.tribulation ? '渡劫 · ' : '突破 · '}
                  {breakthrough.targetLabel}
                </span>
                <span className="rate">{Math.round(breakthrough.chance * 100)}%</span>
              </div>
              <div className="line">
                <span className="k">修为</span>
                <span className={'v ' + (cultivation.progress >= 1 ? 'ok' : 'no')}>
                  {fmtInt(cultivation.exp)} / {fmtInt(cultivation.need)}（{fmtPct(cultivation.progress)}）
                </span>
              </div>
              <div className="line">
                <span className="k">材料</span>
                <span className={'v ' + (breakthrough.materialCount === 0 ? '' : breakthrough.materialHave >= breakthrough.materialCount ? 'ok' : 'no')}>
                  {breakthrough.materialCount === 0
                    ? '无需'
                    : breakthrough.materialTier + ' 阶材料 ' + breakthrough.materialHave + ' / ' + breakthrough.materialCount}
                </span>
              </div>
              <div className="line">
                <span className="k">灵石</span>
                <span className="v">{fmtInt(breakthrough.stoneCost)}</span>
              </div>
              <div className="line">
                <span className="k">护法</span>
                <span className="v">{guardian ? guardian.name + '（' + realmLabel(guardian.realm, guardian.stage) + '）' : '无'}</span>
              </div>
              <div className="line">
                <span className="k">失败惩罚</span>
                <span className="v">{breakthrough.tribulation ? '50% 身死 · 修为 -30% · 重伤 3 回合' : '修为 -30% · 受伤 1 回合'}</span>
              </div>
              <div style={{ display: 'flex', gap: 10, marginTop: 12 }}>
                <Btn
                  tone="gold"
                  disabled={!!breakthrough.blocked}
                  title={breakthrough.blocked ?? ''}
                  onClick={() => openModal({ kind: 'breakthrough', charId: character.id })}
                >
                  {breakthrough.tribulation ? '开始渡劫' : '开始突破'}
                </Btn>
                <Btn
                  tone="dim"
                  disabled={!faction || faction.resources.stone < 100 * character.realm}
                  onClick={() => dispatch({ kind: 'award', charId: character.id })}
                >
                  赏赐（{100 * character.realm} 灵石）
                </Btn>
              </div>
              {breakthrough.blocked ? (
                <div style={{ marginTop: 8, fontSize: 10, color: 'var(--danger)' }}>{breakthrough.blocked}</div>
              ) : null}
            </div>
          </div>

          <div className="char-side">
            <Section title="护法 / 同门">
              {guardian ? (
                <UnitLine
                  name={guardian.name}
                  realm={realmLabel(guardian.realm, guardian.stage)}
                  power={'护法'}
                  onClick={() => openModal({ kind: 'character', charId: guardian.id })}
                />
              ) : (
                <Empty>无更高境界护法</Empty>
              )}
              {peers.slice(0, 4).map((peer) => (
                <UnitLine
                  key={peer.id}
                  name={peer.name}
                  realm={realmLabel(peer.realm, peer.stage)}
                  onClick={() => openModal({ kind: 'character', charId: peer.id })}
                />
              ))}
            </Section>

            <Section title="修行加成">
              {cultivation.sources.map((source) => (
                <KV key={source.label} k={source.label} v={fmtSignedPct(source.pct, 0)} tone={source.pct >= 0 ? 'up' : 'down'} />
              ))}
              <KV k="境界基础速度" v={fmtInt(REALMS[character.realm].baseSpeed) + ' / 年'} />
              <KV k="实际速度" v={fmtInt(cultivation.rate) + ' / 年'} tone="gold" />
            </Section>

            <Section title="词条详解">
              {character.traits.length === 0 ? <Empty>无</Empty> : null}
              {character.traits.map((key) => (
                <div key={key} style={{ marginBottom: 8 }}>
                  <Tag tone={TRAITS[key]?.kind === 'negative' ? 'red' : TRAITS[key]?.kind === 'positive' ? 'gold' : undefined}>
                    {TRAITS[key]?.name ?? key}
                  </Tag>
                  <div style={{ fontSize: 10, color: 'var(--muted)', lineHeight: 1.7, marginTop: 3 }}>
                    {TRAITS[key]?.desc ?? ''}
                  </div>
                </div>
              ))}
            </Section>

            <Section title="经历">
              {character.history.slice(0, 6).map((entry, index) => (
                <div key={index} style={{ fontSize: 11, color: 'var(--muted)', lineHeight: 1.9 }}>
                  {entry.year} 年 · {entry.text}
                </div>
              ))}
            </Section>
          </div>
        </div>
      </div>
    </Sheet>
  )
}
