/** 顶栏：势力、纪年、四种资源、胜利进度、菜单 */
import { useGameStore } from '../../store/gameStore'
import { factionSummary, victoryProgress } from '../../core/selectors'
import { yearOf } from '../../core/state'
import { modeName } from '../../core/data/modes'
import { tierTotals } from '../../core/data/materials'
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
  const materialTotals = tierTotals(materials)
  const tiers = Object.keys(materialTotals)
    .map(Number)
    .filter((tier) => (materialTotals[tier] ?? 0) > 0)
    .sort((a, b) => a - b)
  const materialLabel =
    tiers.length === 0
      ? '—'
      : tiers
          .slice(-3)
          .map((tier) => tier + '阶×' + fmtInt(materialTotals[tier] ?? 0))
          .join(' ')
  const materialTitle =
    '材料（按阶）：' +
    (tiers.length > 0 ? tiers.map((tier) => tier + '阶 ' + fmtInt(materialTotals[tier] ?? 0)).join(' / ') : '暂无') +
    '。点击打开材料仓库，可查看来源、按类筛选与坊市买卖。'

  return (
    <header className="topbar">
      <div className="seal">{player.seal}</div>
      <div className="faction">
        <b>{player.name}</b>
        <span>
          天元{yearOf(game)}年 · {season} · {modeName(game.mode)}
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
        <div
          className="chip clickable"
          title={materialTitle}
          role="button"
          tabIndex={0}
          onClick={() => openModal({ kind: 'warehouse' })}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              event.stopPropagation()
              openModal({ kind: 'warehouse' })
            }
          }}
        >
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
        <span className="vtag" title="九仙降世：首次通关 9 处不同秘境，集齐九道仙缘">
          九仙 <b>{victory.ritual.immortalSeals}/{victory.ritual.immortalGoal}</b>
        </span>
        <span className="vtag" title="邪祭天开：在城中以人口献祭，累计 9000 血值">
          邪祭 <b>{fmtCompact(victory.ritual.blood)}/{fmtCompact(victory.ritual.bloodGoal)}</b>
        </span>
        <span
          className={'vtag' + (victory.hegemony.leader ? '' : ' locked')}
          title="盟主共主：成为盟主，联盟控制全部城池，且你占联盟城池一半以上"
        >
          盟主 <b>
            {victory.hegemony.current}/{victory.hegemony.total}
          </b>
        </span>
        <span className="vtag" title="亲自占领全部城池即胜利">
          霸业 <b>
            {victory.conquest.current}/{victory.conquest.total}
          </b>
        </span>
      </div>

      <button type="button" className="icon-btn" title="菜单（存档 / 设置）" onClick={() => openModal({ kind: 'menu' })}>
        ☰
      </button>
    </header>
  )
}
