/** 菜单、帮助、结局 */
import { useState } from 'react'
import { useGameStore } from '../../store/gameStore'
import { serializeSave, deserializeSave } from '../../core/save'
import { downloadText, pickFile } from '../../lib/storage'
import { yearOf } from '../../core/state'
import { modeName } from '../../core/data/modes'
import { fmtInt } from '../../core/format'
import { Btn, Sheet } from '../components/Controls'

export function MenuScreen() {
  const game = useGameStore((state) => state.game)
  const closeModal = useGameStore((state) => state.closeModal)
  const openModal = useGameStore((state) => state.openModal)
  const openStartScreen = useGameStore((state) => state.openStartScreen)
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
            <span className="sub">八域地图、逐格行军、宗门权斗、统一仓库与六条胜利线</span>
          </span>
          <span className="side">查看</span>
        </button>
        <button type="button" className="menu-row" onClick={openStartScreen}>
          <span>
            <span className="nm">新开一局</span>
            <span className="sub">选择难度（简单/一般/困难/极限）与特殊条件，可指定随机种子</span>
          </span>
          <span className="side">开局</span>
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
              notify('再点一次进入开局页，当前进度将被覆盖', 'error')
              return
            }
            openStartScreen()
          }}
        >
          <span>
            <span className="nm">重新开始</span>
            <span className="sub">{confirmRestart ? '再次点击确认，当前进度不可恢复' : '以新的随机种子开一局'}</span>
          </span>
          <span className="side">{confirmRestart ? '确认' : '重开'}</span>
        </button>

        <div style={{ marginTop: 16, fontSize: 10, color: 'var(--muted)', lineHeight: 1.8 }}>
          当前模式：{modeName(game.mode)} · 第 {game.turn} / {game.maxTurns} 回合。
          游戏每回合自动保存在浏览器本地；换浏览器或清缓存会丢失，重要进度请用「导出存档」。
          版本 v0.5.0 · 存档结构 v{game.schemaVersion}
        </div>
      </div>
    </Sheet>
  )
}

export function HelpScreen() {
  const closeModal = useGameStore((state) => state.closeModal)
  return (
    <Sheet title="玩法说明" subtitle="v0.5 · 逐格行军 / 拦截 / 权斗 / 统一仓库 / 六线胜利" onClose={closeModal} className="help">
      <div className="help-body">
        <h4>一回合做什么</h4>
        <ul>
          <li>每回合 = 一年。点右下角「结束回合」推进，快捷键 <kbd>空格</kbd>。</li>
          <li>点击地图上的城池查看详情，右栏「进入城池」打开城池面板：建造、升级、调税率、任命、招揽、扩建、炼丹炼器。</li>
          <li>把鼠标放到地图上的菱形标记可看资源点与秘境；左栏「秘境」可直接进入派遣界面。</li>
        </ul>
        <h4>大地图、地形与逐格行军</h4>
        <ul>
          <li>v0.5 地图为 72×46（3312 格），共 37 座城、56 个资源点、20 处秘境，分八域：中州、东境、北荒、西漠、南疆、幽海、东海、南荒。</li>
          <li>山峰、湖泊、河流、海渊不可通行；河流只能从「渡口」过。山脉与渡口是真正的兵家必争之地。</li>
          <li>出兵按地形代价寻路，每回合 6 点移动力逐格推进；进入沼泽、荒漠、火山、雪原时立即结算损兵与负伤。</li>
          <li>左栏「待决事务」里的军团行可打开军团指令：当前格 / 总格数、切换「主动截击」或改道。截击姿态会在 3 格内锁定敌军，靠拢后自动打野战；敌我军团相邻也会自动交战。</li>
          <li>野战败方残部退回最近友城，胜方继续行军；两支军团每回合最多各打一场。</li>
        </ul>
        <h4>势力、外交与联盟</h4>
        <ul>
          <li>天下共 12 家：青玄宗（你）、赤霄阁、万兽谷、玄天剑宗、药王谷、幽冥教、散修盟、南疆巫族、太虚道宫、天机阁、血河宗、金乌商盟；分友好 / 中立 / 敌对。</li>
          <li>AI 不再全图作弊：它们只对自己视野内的城池有实时情报，旧报 10 回合内有效且守军估计会随时间虚高；缺情报时会花钱遣探。</li>
          <li>右栏「外交」页可结盟、宣战、停战、赠礼；攻击任何有主城池前必须已宣战，盟友不可互攻。</li>
          <li>联盟最多 4 家。盟主每 10 回合由成员推选一次，票权看威望（城池、战力、声望、竞选投入）与关系；你可花 800 灵石 + 8 声望竞选。</li>
          <li>盟主可指定共同进攻目标，盟员会自动参战；盟主还抽盟员 5% 年入。玩家成为盟主且联盟控制全部城池、你占其中一半以上，即可达成「盟主共主」胜利。</li>
          <li>AI 会按关系与实力宣战、停战、遣使结盟；收到的使节在左栏「外交来使」里接受或拒绝。</li>
        </ul>
        <h4>难度与特殊条件</h4>
        <ul>
          <li>开局页可选简单 / 一般 / 困难 / 极限，并叠加最多 10 个特殊条件（天灾、灵气枯竭、群雄并起、妖潮、封灵、寿元如刀、秘境紊乱、铁血征服、一城之力、商路断绝）。</li>
          <li>难度修正全部是可见乘数：玩家/AI 收入、修炼、战力、AI 侵略性、突破成功率、负面事件强度、坊市价格、寿元与回合上限。</li>
          <li>「封灵禁制」下无法开启自动突破；「一城之力」开局只剩山门；「铁血征服」关闭盟主胜利线。</li>
          <li>模式写入存档；菜单「新开一局」可重新选择。同种子 + 同模式 + 同操作 = 同一局。</li>
        </ul>
        <h4>城池扩建</h4>
        <ul>
          <li>城池 1–5 级：集镇 → 县城 → 郡城 → 州城 → 王城。等级决定人口上限、建筑槽位与城防系数。</li>
          <li>扩建条件：人口 ≥ 当前上限 25%、忠诚 ≥50、灵石足够；工期 4–7 回合，期间可正常建造。</li>
          <li>城池面板左侧「城池扩建」里可看下一级收益与当前进度。</li>
        </ul>
        <h4>修行与突破</h4>
        <ul>
          <li>境界共九重：练气、筑基、金丹、元婴、化神、炼虚、合体、大乘、渡劫；每境分初/中/后期，v0.3 上限为渡劫圆满。</li>
          <li>修为圆满后按成功率判定：<b>≥20% 自动突破</b>；<b>&lt;20% 需要你手动处理</b>。开关在菜单里。</li>
          <li>左栏「突破待办」列出所有圆满弟子，点「一键突破」会对条件满足者逐个判定（含低成功率者）。</li>
          <li>自动突破对天劫同样生效：不想让掌门冒险时，先在菜单里关闭自动突破，再手动确认渡劫。</li>
          <li>跨大境界要灵石与对应阶材料；跨入元婴、渡劫会触发天劫，失败有 50% 身死。</li>
          <li>护法（同城更高境界修士）、灵根、悟性、词条、法宝、破障丹都会提高成功率；成功率构成在突破确认页可见。</li>
        </ul>
        <h4>材料与秘境</h4>
        <ul>
          <li>材料 5 阶 × 5 类，共 25 种：灵草、矿石、兽材、灵玉、遗物。不同类别用于不同配方。</li>
          <li>来源：资源点按类年产、秘境按主题掉落、随机事件、坊市买卖；城中建「库房」可提高资源点材料产出。</li>
          <li>顶栏「仓库」或左栏「仓库」打开统一仓库：材料、丹药、武器、护甲与宝物都在这里，可按阶/类筛选、搜索、查看来源与买卖价。</li>
          <li>秘境按地形寻路代价判定（≤14），派 1–3 名弟子，成功率 = 队伍战力 /（战力 + 难度），下限 10%。</li>
          <li>成功得对应类别的高阶材料、灵石与修为，可能直接带出成品；失败弟子重伤 2 回合。秘境每 3 回合可再闯。</li>
        </ul>
        <h4>炼丹与炼器</h4>
        <ul>
          <li>城中建「丹房」炼丹药，建「器坊」炼武器/护甲/饰品；作坊等级决定可炼配方阶与成品品质。</li>
          <li>配方消耗「阶 + 类」材料：丹方多用灵草，剑与甲多用矿石/兽材，饰品与破境丹多用灵玉，高阶配方需遗物。</li>
          <li>品质分下品/中品/上品/极品，倍率 1 / 1.5 / 2.2 / 3.2 倍；材料与灵石是唯一成本，炼制即时完成。</li>
          <li>在修士档案「法宝与丹药」里给弟子装备（武器/护甲/饰品各一件）、卸下、更换或服用丹药。</li>
        </ul>
        <h4>战斗</h4>
        <ul>
          <li>在城池面板点「出征」，选择目标城与随行修士、凡兵，发兵后按真实路径经过若干回合抵达。</li>
          <li>抵达时按双方战力计算胜率，胜则破城，败则残部退回；途经险地会先结算行军损耗。</li>
          <li>守军战力 =（修士战力 + 凡兵/100）× 城防系数 ×（1 + 大阵/主将/地形加成）。</li>
        </ul>
        <h4>战争迷雾与遣探</h4>
        <ul>
          <li>未探明区域被迷雾覆盖；己方城池按等级提供 8–14 格视野，都城额外 +1，行军中的军团提供 2 格视野。</li>
          <li>敌人进入视野才能看到实时城防/守军；离开视野后保留 12 回合旧报，旧报可参考但数字可能已变。</li>
          <li>右栏敌城面板可花 200 灵石「遣探」，探明目标周围 4 格并刷新情报。</li>
        </ul>
        <h4>刺杀与单挑</h4>
        <ul>
          <li>在城池面板或敌城面板打开「密战」。刺杀花 400 灵石，失败只伤刺客；单挑免费，但败者阵亡。</li>
          <li>两者都要求已宣战、目标城池有详细情报，且行动者本回合未出行、未受伤。</li>
          <li>成功率取决于双方战力、词条（影遁、剑心、煞气等）与情报新鲜度；行动前会显示预估。</li>
        </ul>
        <h4>六条胜利线</h4>
        <ul>
          <li><b>九仙降世</b>：首次通关 9 处不同秘境，各得 1 道仙缘；集齐 9 道即胜。</li>
          <li><b>邪祭天开</b>：需在城中建「血祭坛」；每回合限一次、同城冷却 4 回合，人口与忠诚成本随血值递增，且有反噬概率。累计 9000 血值判胜。</li>
          <li><b>白日飞升</b>：渡劫圆满弟子消耗 20000 灵石、9 份 5 阶材料与 60 声望，闭关 3 回合；途中可能遭天劫，破关即胜。</li>
          <li><b>万民归心</b>：占领半数以上城池，平均忠诚 ≥85、单城 ≥70、声望 ≥80，即德化天下。</li>
          <li><b>盟主共主</b>：以盟主身份让联盟控制全部城池，且你占联盟一半以上。</li>
          <li><b>霸业</b>：亲自占领全部城池。六条线并行，顶栏与左栏实时显示进度。</li>
        </ul>
        <h4>宗门内部权斗</h4>
        <ul>
          <li>每宗内部有剑堂、丹堂、律堂三派。影响力由成员战力、官职与忠诚推导；某派影响力 ≥50% 时给全宗加成（战力 / 修炼 / 忠诚）。</li>
          <li>掌门权威随平均忠诚与动荡漂移。某派影响力 ≥60%、权威 &lt;45、动荡 ≥25 时会逼宫，3 回合内必须处理。</li>
          <li>平时可「安抚」降影响、「擢升」加影响、「清洗」大幅降影响并逐出成员；逼宫时可妥协、镇压或退位。镇压失败可能丢城，退位直接终局。</li>
          <li>权斗入口在左栏「宗门权斗」或城池面板的宗门入口。</li>
        </ul>
        <h4>建筑上限与调兵</h4>
        <ul>
          <li>城主府、丹房、聚灵阵等全部建筑扩到 6 级，但当前可升上限 = 城池等级 + 1：集镇 Lv.2、县城 Lv.3、郡城 Lv.4、州城 Lv.5、王城 Lv.6。</li>
          <li>城池面板「调兵 · 驰援友城」可把修士与凡兵从一座本宗城池派往另一座；抵达后并入驻军，不触发战斗。</li>
          <li>行军中的调兵会出现在左栏待决事务与地图上；调走的修士会卸任原官职。</li>
        </ul>
        <h4>胜利与存档</h4>
        <ul>
          <li>六条胜利线见上；标准局 180 回合（随难度 160–200），超时、失去全部城池或被废/镇压失败丢光都城都会判负。</li>
          <li>每回合自动保存；菜单里可导出/导入 JSON。v0.1–v0.4 存档读入时会自动迁移到 v0.5。</li>
          <li>同一随机种子 + 同一模式 + 同样操作 = 同样结果，可用于复盘。</li>
        </ul>
        <h4>仓库（v0.5 合并）</h4>
        <ul>
          <li>材料仓库与府库已合并为「仓库」，顶栏一个入口；按总览 / 材料 / 丹药 / 武器 / 护甲 / 宝物分类查看。</li>
          <li>符纂是预留品类：后续扩展 ItemKind 与配方后，仓库会自动出现新标签，无需重做面板。</li>
          <li>成品只存配方 + 品质，数值实时展开；装备后从仓库移入修士档案，卸下回库。</li>
        </ul>
      </div>
    </Sheet>
  )
}

export function EndingScreen() {
  const game = useGameStore((state) => state.game)
  const openStartScreen = useGameStore((state) => state.openStartScreen)
  const won = game.status === 'won'
  const cities = Object.values(game.cities).filter((city) => city.owner === game.playerId).length

  return (
    <div className="ending-layer">
      <div className="ending">
        <div className="kicker">天元 {yearOf(game)} 年 · {modeName(game.mode)} · 终局</div>
        <div className={'tt' + (won ? '' : ' lost')}>
          {won
            ? game.ending?.includes('九仙')
              ? '九仙降世'
              : game.ending?.includes('邪祭')
                ? '邪祭天开'
                : game.ending?.includes('飞升')
                  ? '白日飞升'
                  : game.ending?.includes('万民')
                    ? '万民归心'
                    : game.ending?.includes('盟主')
                      ? '盟主共主'
                      : '一统八域'
            : game.ending?.includes('被废')
              ? '宗门易主'
              : '道阻且长'}
        </div>
        <div className="desc">
          {game.ending ?? (won ? '青玄宗之名，自此写入八域史册。' : '山门犹在，来日方长。')}
          <br />
          {won
            ? game.ending?.includes('九仙')
              ? '九道仙缘归一，人间再无不散之宴。'
              : game.ending?.includes('邪祭')
                ? '血祭既成，八域只余一种声音。'
                : game.ending?.includes('飞升')
                  ? '天门开处，人间再无青玄子。'
                  : game.ending?.includes('万民')
                    ? '不战而屈人之兵，善之善者也。'
                    : '九仙未降，人间已定。'
            : '重整旗鼓，或可再战。'}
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
            <div className="k">盟主选举</div>
            <div className="v">{game.stats.electionsWon} 胜</div>
          </div>
          <div className="stat">
            <div className="k">刺杀 / 单挑</div>
            <div className="v">{game.stats.assassinations} / {game.stats.duelsWon}</div>
          </div>
          <div className="stat">
            <div className="k">血祭</div>
            <div className="v">{game.stats.sacrifices} 次</div>
          </div>
          <div className="stat">
            <div className="k">材料入库</div>
            <div className="v">{fmtInt(game.stats.materialsGathered)}</div>
          </div>
        </div>
        <Btn tone="gold" onClick={openStartScreen}>
          再来一局
        </Btn>
      </div>
    </div>
  )
}
