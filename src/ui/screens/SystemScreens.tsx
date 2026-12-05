/** 菜单、帮助、结局 */
import { useState } from 'react'
import { useGameStore } from '../../store/gameStore'
import { serializeSave, deserializeSave } from '../../core/save'
import { downloadText, pickFile } from '../../lib/storage'
import { yearOf } from '../../core/state'
import { fmtInt } from '../../core/format'
import { Btn, Sheet } from '../components/Controls'

export function MenuScreen() {
  const game = useGameStore((state) => state.game)
  const closeModal = useGameStore((state) => state.closeModal)
  const openModal = useGameStore((state) => state.openModal)
  const newGame = useGameStore((state) => state.newGame)
  const replaceGame = useGameStore((state) => state.replaceGame)
  const notify = useGameStore((state) => state.notify)
  const dispatch = useGameStore((state) => state.dispatch)
  const [confirmRestart, setConfirmRestart] = useState(false)

  const exportSave = () => {
    downloadText('jiuxianjie-save-' + game.turn + '.json', serializeSave(game))
    notify('存档已导出')
  }

  const importSave = async () => {
    const raw = await pickFile()
    if (!raw) return
    const result = deserializeSave(raw)
    if (!result.ok || !result.state) {
      notify(result.error ?? '存档损坏，无法读取', 'error')
      return
    }
    replaceGame(result.state)
    notify(result.warnings.length > 0 ? '存档已读取（' + result.warnings.length + ' 处修复）' : '存档已读取')
    closeModal()
  }

  return (
    <Sheet title="菜单" subtitle={'天元' + yearOf(game) + '年 · 第 ' + game.turn + ' 回合'} onClose={closeModal} className="menu">
      <div className="menu-body">
        <button type="button" className="menu-row" onClick={exportSave}>
          <span>
            <span className="nm">导出存档</span>
            <span className="sub">下载 JSON，可备份或换设备续玩</span>
          </span>
          <span className="side">JSON</span>
        </button>
        <button type="button" className="menu-row" onClick={importSave}>
          <span>
            <span className="nm">导入存档</span>
            <span className="sub">读取之前导出的 JSON 存档</span>
          </span>
          <span className="side">读取</span>
        </button>
        <button type="button" className="menu-row" onClick={() => openModal({ kind: 'help' })}>
          <span>
            <span className="nm">玩法说明</span>
            <span className="sub">回合流程、战斗、突破、秘境与炼丹炼器</span>
          </span>
          <span className="side">查看</span>
        </button>
        <button
          type="button"
          className="menu-row"
          onClick={() => dispatch({ kind: 'setAutoBreakthrough', enabled: !game.autoBreakthrough })}
        >
          <span>
            <span className="nm">自动突破：{game.autoBreakthrough ? '开启' : '关闭'}</span>
            <span className="sub">
              开启后成功率 ≥20% 的弟子在回合结算时自动突破；低于 20% 的始终需要手动处理
            </span>
          </span>
          <span className="side">{game.autoBreakthrough ? '关闭它' : '开启它'}</span>
        </button>
        <button
          type="button"
          className="menu-row"
          onClick={() => {
            if (!confirmRestart) {
              setConfirmRestart(true)
              notify('再点一次确认重开，当前进度将被覆盖', 'error')
              return
            }
            newGame()
            closeModal()
          }}
        >
          <span>
            <span className="nm">重新开始</span>
            <span className="sub">{confirmRestart ? '再次点击确认，当前进度不可恢复' : '以新的随机种子开一局'}</span>
          </span>
          <span className="side">{confirmRestart ? '确认' : '重开'}</span>
        </button>

        <div style={{ marginTop: 16, fontSize: 10, color: 'var(--muted)', lineHeight: 1.8 }}>
          游戏每回合自动保存在浏览器本地；换浏览器或清缓存会丢失，
          重要进度请用「导出存档」。版本 v0.2.0 · 存档结构 v{game.schemaVersion}
        </div>
      </div>
    </Sheet>
  )
}

export function HelpScreen() {
  const closeModal = useGameStore((state) => state.closeModal)
  return (
    <Sheet title="玩法说明" subtitle="v0.2 · 城池扩建 / 九境 / 秘境 / 炼丹炼器" onClose={closeModal} className="help">
      <div className="help-body">
        <h4>一回合做什么</h4>
        <ul>
          <li>每回合 = 一年。点右下角「结束回合」推进，快捷键 <kbd>空格</kbd>。</li>
          <li>点击地图上的城池查看详情，右栏「进入城池」打开城池面板：建造、升级、调税率、任命、招揽、扩建、炼丹炼器。</li>
          <li>把鼠标放到地图上的菱形标记可看资源点与秘境；左栏「秘境」可直接进入派遣界面。</li>
        </ul>
        <h4>城池扩建</h4>
        <ul>
          <li>城池 1–5 级：集镇 → 县城 → 郡城 → 州城 → 王城。等级决定人口上限、建筑槽位与城防系数。</li>
          <li>扩建条件：人口 ≥ 当前上限 25%、忠诚 ≥50、灵石足够；工期 4–7 回合，期间可正常建造。</li>
          <li>城池面板左侧「城池扩建」里可看下一级收益与当前进度。</li>
        </ul>
        <h4>修行与突破</h4>
        <ul>
          <li>境界共九重：练气、筑基、金丹、元婴、化神、炼虚、合体、大乘、渡劫；每境分初/中/后期，v0.2 上限为渡劫圆满。</li>
          <li>修为圆满后按成功率判定：<b>≥20% 自动突破</b>；<b>&lt;20% 需要你手动处理</b>。开关在菜单里。</li>
          <li>左栏「突破待办」列出所有圆满弟子，点「一键突破」会对条件满足者逐个判定（含低成功率者）。</li>
          <li>自动突破对天劫同样生效：不想让掌门冒险时，先在菜单里关闭自动突破，再手动确认渡劫。</li>
          <li>跨大境界要灵石与对应阶材料；跨入元婴、渡劫会触发天劫，失败有 50% 身死。</li>
          <li>护法（同城更高境界修士）、灵根、悟性、词条、法宝、破障丹都会提高成功率；成功率构成在突破确认页可见。</li>
        </ul>
        <h4>材料与秘境</h4>
        <ul>
          <li>材料分 1–5 阶，来源：资源点每年产出、随机事件、秘境掉落、坊市收购（需集市 ≥1 级）。</li>
          <li>秘境按直线距离判定（6 格内），派 1–3 名弟子，成功率 = 队伍战力 /（战力 + 难度），下限 10%。</li>
          <li>成功得高階材料、灵石与修为，可能直接带出成品；失败弟子重伤 2 回合。秘境每 3 回合可再闯。</li>
        </ul>
        <h4>炼丹与炼器</h4>
        <ul>
          <li>城中建「丹房」炼丹药，建「器坊」炼武器/护甲/饰品；作坊等级决定可炼配方阶与成品品质。</li>
          <li>品质分下品/中品/上品/极品，倍率 1 / 1.5 / 2.2 / 3.2 倍；材料与灵石是唯一成本，炼制即时完成。</li>
          <li>在修士档案「法宝与丹药」里给弟子装备（武器/护甲/饰品各一件）、卸下、更换或服用丹药。</li>
          <li>丹药效果有即时（修为、寿元、疗伤、忠诚）与限时（破障丹 5 回合 +12% 突破）两类。</li>
        </ul>
        <h4>战斗</h4>
        <ul>
          <li>在城池面板点「出征」，选择目标城与随行修士、凡兵，发兵后按距离经过若干回合抵达。</li>
          <li>抵达时按双方战力计算胜率，胜则破城，败则残部退回。</li>
          <li>守军战力 =（修士战力 + 凡兵/100）× 城防系数 ×（1 + 大阵/主将加成）。</li>
        </ul>
        <h4>胜利与存档</h4>
        <ul>
          <li>当前胜利线：占领全部 12 座城池；150 回合内未统一即失败。九仙与邪祭在 v0.3 开放。</li>
          <li>每回合自动保存；菜单里可导出/导入 JSON。v0.1 存档读入时会自动迁移到 v0.2。</li>
          <li>同一随机种子 + 同样操作 = 同样结果，可用于复盘。</li>
        </ul>
      </div>
    </Sheet>
  )
}

export function EndingScreen() {
  const game = useGameStore((state) => state.game)
  const newGame = useGameStore((state) => state.newGame)
  const won = game.status === 'won'
  const player = game.factions[game.playerId]
  const cities = Object.values(game.cities).filter((city) => city.owner === game.playerId).length

  return (
    <div className="ending-layer">
      <div className="ending">
        <div className="kicker">天元 {yearOf(game)} 年 · 终局</div>
        <div className={'tt' + (won ? '' : ' lost')}>{won ? '一统东域' : '道阻且长'}</div>
        <div className="desc">
          {game.ending ?? (won ? '青玄宗之名，自此写入东域史册。' : '山门犹在，来日方长。')}
          <br />
          {won ? '九仙未降，人间已定。' : '重整旗鼓，或可再战。'}
        </div>
        <div className="stats">
          <div className="stat">
            <div className="k">城池</div>
            <div className="v">{cities} / {Object.keys(game.cities).length}</div>
          </div>
          <div className="stat">
            <div className="k">回合</div>
            <div className="v">{game.turn}</div>
          </div>
          <div className="stat">
            <div className="k">战报</div>
            <div className="v">{game.stats.battles}</div>
          </div>
          <div className="stat">
            <div className="k">灵石</div>
            <div className="v">{fmtInt(player.resources.stone)}</div>
          </div>
        </div>
        <Btn tone="gold" onClick={() => newGame()}>
          再来一局
        </Btn>
      </div>
    </div>
  )
}
