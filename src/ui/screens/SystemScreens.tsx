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
            <span className="sub">回合流程、战斗、突破与存档</span>
          </span>
          <span className="side">查看</span>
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
          重要进度请用「导出存档」。版本 v0.1.0 · 存档结构 v{game.schemaVersion}
        </div>
      </div>
    </Sheet>
  )
}

export function HelpScreen() {
  const closeModal = useGameStore((state) => state.closeModal)
  return (
    <Sheet title="玩法说明" subtitle="v0.1 垂直切片" onClose={closeModal} className="help">
      <div className="help-body">
        <h4>一回合做什么</h4>
        <ul>
          <li>每回合 = 一年。点右下角「结束回合」推进，快捷键 <kbd>空格</kbd>。</li>
          <li>点击地图上的城池查看详情，双击标题栏的「进入城池」打开城池面板。</li>
          <li>城池面板里可以建造、升级建筑、调税率、任命城主/主将/治安官、招揽新弟子。</li>
          <li>修士面板里可以看修为进度、词条、护法，修为圆满后「开始突破」。</li>
        </ul>
        <h4>战斗</h4>
        <ul>
          <li>在城池面板点「出征」，选择目标城与随行修士、凡兵，发兵后按距离经过若干回合抵达。</li>
          <li>抵达时按双方战力计算胜率，胜则破城，败则残部退回。</li>
          <li>守军战力 =（修士战力 + 凡兵/100）× 城防系数 ×（1 + 大阵/主将加成）。</li>
        </ul>
        <h4>突破</h4>
        <ul>
          <li>修为每年自然增长，受灵根、悟性、词条、城池灵气与阵法影响。</li>
          <li>跨大境界需要灵石与对应阶材料；金丹后期 → 元婴初期要走「渡劫」，失败可能身死。</li>
        </ul>
        <h4>胜利</h4>
        <ul>
          <li>v0.1 只有一条胜利线：占领全部 12 座城池。150 回合内未统一即失败。</li>
          <li>九仙降世、邪祭圣器在 v0.2 开放。</li>
        </ul>
        <h4>存档</h4>
        <ul>
          <li>每回合自动保存到浏览器；菜单里可导出/导入 JSON 存档。</li>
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
