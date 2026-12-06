/** 顶栏：势力、纪年、四种资源、胜利进度、菜单 */
import { useGameStore } from '../../store/gameStore'
import { factionSummary, inventoryTotal, victoryProgress } from '../../core/selectors'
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
  const itemTotal = inventoryTotal(game, game.playerId)
  const materialTitle =
    '仓库：材料按阶 ' +
    (tiers.length > 0 ? tiers.map((tier) => tier + '阶 ' + fmtInt(materialTotals[tier] ?? 0)).join(' / ') : '暂无') +
    '；成品 ' + itemTotal + ' 件。点击打开仓库，查看材料、丹药、武器、护甲与宝物。'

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
          <span className="k">仓库</span>
          <b>{materialLabel} · {itemTotal} 件</b>
        </div>
      </div>

      <div className="spacer" />

      <div className="victory">
        <span className="vtag" title="九仙降世：首次通关 9 处不同秘境，集齐九道仙缘">
          九仙 <b>{victory.ritual.immortalSeals}/{victory.ritual.immortalGoal}</b>
        </span>
        <span className="vtag" title="邪祭天开：在血祭坛献祭，累计 9000 血值。每回合一次、同城 4 回合冷却">
          邪祭 <b>{fmtCompact(victory.ritual.blood)}/{fmtCompact(victory.ritual.bloodGoal)}</b>
        </span>
        <span
          className={'vtag' + (victory.ascension.active ? '' : ' locked')}
          title="白日飞升：渡劫圆满的弟子闭关 3 回合，破关即胜利"
        >
          飞升{' '}
          <b>
            {victory.ascension.active
              ? victory.ascension.complete
                ? '破关'
                : victory.ascension.remainingTurns + ' 回合'
              : '未启'}
          </b>
        </span>
        <span
          className="vtag"
          title={
            '万民归心：占领半数以上城池，平均忠诚 ≥' + victory.mandate.goalAverage +
            '，单城 ≥' + victory.mandate.goalMin + '，声望 ≥' + victory.mandate.goalReputation
          }
        >
          民心 <b>{Math.round(victory.mandate.share * 100)}%</b>
        </span>
        <span
          className={'vtag' + (victory.hegemony.leader ? '' : ' locked')}
          title="盟主共主：成为盟主，联盟控制全部城池，且你占联盟城池一半以上"
        >
          盟主 <b>{victory.hegemony.current}/{victory.hegemony.total}</b>
        </span>
        <span className="vtag" title="亲自占领全部城池即胜利">
          霸业 <b>{victory.conquest.current}/{victory.conquest.total}</b>
        </span>
      </div>

      <button type="button" className="icon-btn" title="菜单（存档 / 设置）" onClick={() => openModal({ kind: 'menu' })}>
        ☰
      </button>
    </header>
  )
}
