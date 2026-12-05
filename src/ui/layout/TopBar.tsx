/** 顶栏：势力、纪年、四种资源、胜利进度、菜单 */
import { useGameStore } from '../../store/gameStore'
import { factionSummary, victoryProgress } from '../../core/selectors'
import { yearOf } from '../../core/state'
import { fmtCompact, fmtInt, fmtSigned } from '../../core/format'

const SEASONS = ['春', '夏', '秋', '冬']

export function TopBar() {
  const game = useGameStore((state) => state.game)
  const openModal = useGameStore((state) => state.openModal)
  const player = game.factions[game.playerId]
  const summary = factionSummary(game, game.playerId)
  const victory = victoryProgress(game)
  const season = SEASONS[(game.turn - 1) % 4]

  const materials = player.resources.materials
  const tiers = Object.keys(materials)
    .map(Number)
    .filter((tier) => (materials[tier] ?? 0) > 0)
    .sort((a, b) => a - b)
  const materialLabel =
    tiers.length === 0
      ? '—'
      : tiers
          .slice(-3)
          .map((tier) => tier + '阶×' + fmtInt(materials[tier] ?? 0))
          .join(' ')
  const materialTitle =
    '材料（按阶）：' +
    (tiers.length > 0 ? tiers.map((tier) => tier + '阶 ' + fmtInt(materials[tier] ?? 0)).join(' / ') : '暂无') +
    '。用于突破、炼丹、炼器；可在坊市购买或闯秘境获取。'

  return (
    <header className="topbar">
      <div className="seal">{player.seal}</div>
      <div className="faction">
        <b>{player.name}</b>
        <span>
          天元{yearOf(game)}年 · {season}
        </span>
      </div>

      <div className="res">
        <div className="chip" title="灵石：建造、招募、修炼、突破">
          <i className="ic" />
          <span className="k">灵石</span>
          <b>{fmtInt(player.resources.stone)}</b>
          <em className={summary.netStone < 0 ? 'down' : ''}>{fmtSigned(summary.netStone)}/年</em>
        </div>
        <div className="chip" title="粮食：人口消耗、军队补给">
          <i className="ic gold" />
          <span className="k">粮食</span>
          <b>{fmtInt(player.resources.food)}</b>
          <em className={summary.netFood < 0 ? 'down' : ''}>{fmtSigned(summary.netFood)}/年</em>
        </div>
        <div className="chip" title="人口：税收与兵源">
          <i className="ic blue" />
          <span className="k">人口</span>
          <b>{fmtCompact(summary.population)}</b>
          <em>+2.0%/年</em>
        </div>
        <div className="chip" title={materialTitle}>
          <i className="ic red" />
          <span className="k">材料</span>
          <b>{materialLabel}</b>
        </div>
        <div className="chip" title="府库：成品丹药与法宝，在修士档案里装备或服用">
          <i className="ic blue" />
          <span className="k">府库</span>
          <b>{player.inventory.length} 件</b>
        </div>
      </div>

      <div className="spacer" />

      <div className="victory">
        <span className="vtag locked" title="九仙降世：v0.3 开放">
          九仙 <b>0/9</b>
        </span>
        <span className="vtag" title="统一全部城池即胜利">
          霸业 <b>
            {victory.conquest.current}/{victory.conquest.total}
          </b>
        </span>
        <span className="vtag locked" title="邪祭圣器：v0.3 开放">
          邪祭 <b>0/3</b>
        </span>
      </div>

      <button type="button" className="icon-btn" title="菜单（存档 / 设置）" onClick={() => openModal({ kind: 'menu' })}>
        ☰
      </button>
    </header>
  )
}
