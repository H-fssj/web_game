/** 开局页：难度、特殊条件、随机种子与修正摘要 */
import { useMemo, useState } from 'react'
import { useGameStore } from '../../store/gameStore'
import type { DifficultyKey, GameMode, SpecialConditionKey } from '../../core/types'
import {
  DIFFICULTIES,
  DIFFICULTY_KEYS,
  SPECIAL_CONDITIONS,
  SPECIAL_CONDITION_KEYS,
  computeModeModifiers,
} from '../../core/data/modes'
import { hashSeed } from '../../core/rng'
import { fmtPct } from '../../core/format'
import { Btn } from '../components/Controls'

const MOD_ROWS: Array<{ key: keyof ReturnType<typeof computeModeModifiers>; label: string; kind: 'pct' | 'num' | 'signed' }> = [
  { key: 'playerIncome', label: '玩家收入', kind: 'pct' },
  { key: 'aiIncome', label: 'AI 收入', kind: 'pct' },
  { key: 'playerCult', label: '玩家修炼', kind: 'pct' },
  { key: 'aiCult', label: 'AI 修炼', kind: 'pct' },
  { key: 'playerPower', label: '玩家战力', kind: 'pct' },
  { key: 'aiPower', label: 'AI 战力', kind: 'pct' },
  { key: 'aiAggression', label: 'AI 侵略性', kind: 'pct' },
  { key: 'breakthroughBonus', label: '突破成功率', kind: 'signed' },
  { key: 'eventSeverity', label: '负面事件', kind: 'pct' },
  { key: 'priceMultiplier', label: '坊市价格', kind: 'pct' },
  { key: 'lifespanMultiplier', label: '寿元', kind: 'pct' },
  { key: 'maxTurns', label: '回合上限', kind: 'num' },
]

function fmtMod(value: number, kind: 'pct' | 'num' | 'signed'): string {
  if (kind === 'num') return String(Math.round(value))
  if (kind === 'signed') return (value >= 0 ? '+' : '') + Math.round(value) + '%'
  return fmtPct(value, 0)
}

export function StartScreen() {
  const game = useGameStore((state) => state.game)
  const newGame = useGameStore((state) => state.newGame)
  const closeStartScreen = useGameStore((state) => state.closeStartScreen)
  const [difficulty, setDifficulty] = useState<DifficultyKey>(game.mode.difficulty)
  const [conditions, setConditions] = useState<SpecialConditionKey[]>([...game.mode.conditions])
  const [seedText, setSeedText] = useState('')

  const mode: GameMode = { difficulty, conditions }
  const mods = useMemo(() => computeModeModifiers(mode), [difficulty, conditions])
  const score = DIFFICULTIES[difficulty].scoreMultiplier + conditions.reduce((sum, key) => sum + SPECIAL_CONDITIONS[key].score, 0)
  const canResume = game.turn > 1 || game.stats.battles > 0 || game.log.length > 6

  const toggleCondition = (key: SpecialConditionKey) => {
    setConditions((current) => (current.includes(key) ? current.filter((item) => item !== key) : [...current, key]))
  }

  const start = () => {
    const seed = seedText.trim() ? hashSeed(seedText.trim()) : undefined
    newGame(seed, mode)
  }

  return (
    <div className="start-layer">
      <div className="start-panel scroll">
        <div className="start-head">
          <div className="kicker">浏览器单机修仙 4X · v0.5</div>
          <h1>九仙劫</h1>
          <p>
            八域大地图、十二方势力、逐格行军与军团拦截、宗门内部权斗、六条胜利线。
            先定难度，再选条件——每一条都会真实进入结算。
          </p>
        </div>

        <div className="start-section">
          <div className="start-section-head">
            <h3>一、难度</h3>
            <span>四档乘数可查，不存在隐藏规则</span>
          </div>
          <div className="diff-grid">
            {DIFFICULTY_KEYS.map((key) => {
              const def = DIFFICULTIES[key]
              const active = key === difficulty
              return (
                <button
                  key={key}
                  type="button"
                  className={'diff-card' + (active ? ' on' : '')}
                  onClick={() => setDifficulty(key)}
                >
                  <div className="diff-top">
                    <b>{def.name}</b>
                    <span className="diff-score">评分 ×{def.scoreMultiplier.toFixed(2)}</span>
                  </div>
                  <div className="diff-tag">{def.tagline}</div>
                  <div className="diff-desc">{def.desc}</div>
                  <div className="diff-meta">
                    <span>收入 {fmtPct(def.playerIncome, 0)}</span>
                    <span>修炼 {fmtPct(def.playerCult, 0)}</span>
                    <span>AI 侵略 {fmtPct(def.aiAggression, 0)}</span>
                    <span>{def.maxTurns} 回合</span>
                  </div>
                </button>
              )
            })}
          </div>
        </div>

        <div className="start-section">
          <div className="start-section-head">
            <h3>二、特殊条件</h3>
            <span>可多选；每项都会改变一局的核心变量</span>
          </div>
          <div className="cond-grid">
            {SPECIAL_CONDITION_KEYS.map((key) => {
              const def = SPECIAL_CONDITIONS[key]
              const active = conditions.includes(key)
              return (
                <button
                  key={key}
                  type="button"
                  className={'cond-card' + (active ? ' on' : '')}
                  onClick={() => toggleCondition(key)}
                >
                  <div className="cond-top">
                    <b>{def.name}</b>
                    <span>+{def.score.toFixed(2)}</span>
                  </div>
                  <div className="cond-effect">{def.effect}</div>
                  <div className="cond-desc">{def.desc}</div>
                </button>
              )
            })}
          </div>
        </div>

        <div className="start-section">
          <div className="start-section-head">
            <h3>三、本局修正与种子</h3>
            <span>当前：{DIFFICULTIES[difficulty].name}{conditions.length > 0 ? ' · ' + conditions.map((key) => SPECIAL_CONDITIONS[key].name).join('、') : ''}</span>
          </div>
          <div className="mode-summary">
            <div className="mode-mods">
              {MOD_ROWS.map((row) => {
                const value = mods[row.key]
                if (typeof value !== 'number') return null
                const good = row.key.startsWith('player') || row.key === 'breakthroughBonus' || row.key === 'maxTurns'
                const bad = row.key.startsWith('ai') || row.key === 'eventSeverity' || row.key === 'priceMultiplier'
                return (
                  <div className="mode-mod" key={row.key}>
                    <span>{row.label}</span>
                    <b className={good ? 'up' : bad ? 'down' : ''}>{fmtMod(value, row.kind)}</b>
                  </div>
                )
              })}
            </div>
            <div className="mode-side">
              <div className="mode-score">
                <span>挑战倍率</span>
                <b>×{score.toFixed(2)}</b>
              </div>
              <label className="seed-field">
                <span>随机种子（可选）</span>
                <input
                  value={seedText}
                  onChange={(event) => setSeedText(event.target.value)}
                  placeholder="留空则随机"
                  maxLength={32}
                />
              </label>
              <div className="start-note">
                同一种子 + 同一模式 + 同样操作 = 同一局。开局后可在菜单查看当前模式。
              </div>
            </div>
          </div>
        </div>

        <div className="start-footer">
          <div className="start-footer-mode">
            <b>{DIFFICULTIES[difficulty].name}</b>
            <span>
              {conditions.length > 0 ? conditions.map((key) => SPECIAL_CONDITIONS[key].name).join('、') : '无特殊条件'}
              {' · 挑战倍率 ×' + score.toFixed(2)}
            </span>
          </div>
          <div className="btnrow">
            <Btn tone="gold" onClick={start}>
              以此模式开局
            </Btn>
            {canResume ? (
              <Btn tone="dim" onClick={closeStartScreen}>
                返回当前局
              </Btn>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  )
}

