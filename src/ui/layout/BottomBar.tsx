/** 底栏：最近纪事、回合信息、结束回合 */
import { useEffect, useRef, useState } from 'react'
import { useGameStore } from '../../store/gameStore'

export function BottomBar() {
  const game = useGameStore((state) => state.game)
  const dispatch = useGameStore((state) => state.dispatch)
  const recent = game.log.slice(-3)
  const ended = game.status !== 'playing'
  const lastId = recent.length > 0 ? recent[recent.length - 1].id : 0
  const logRef = useRef<HTMLDivElement>(null)
  const [clipped, setClipped] = useState(false)

  // 长纪事换行后可能超出可视高度：滚动到底（最新一条在下方），并标出上方还有内容
  useEffect(() => {
    const node = logRef.current
    if (!node) return
    const sync = () => {
      node.scrollTop = node.scrollHeight
      setClipped(node.scrollHeight - node.clientHeight > 2)
    }
    sync()
    window.addEventListener('resize', sync)
    return () => window.removeEventListener('resize', sync)
  }, [lastId, recent.length])

  return (
    <footer className="bottombar">
      <div className={'log' + (clipped ? ' clipped' : '')} ref={logRef}>
        {recent.map((entry) => (
          <div key={entry.id} className={'kind-' + entry.kind} title={entry.text}>
            <b>{entry.year}年</b>
            {entry.text}
          </div>
        ))}
        {recent.length === 0 ? <div className="muted">青岚大陆一片寂静。</div> : null}
      </div>
      <div className="turninfo">
        回合 <b>{game.turn}</b> / {game.maxTurns > 0 ? game.maxTurns : '不限'}
        <br />
        下一回合：天元{game.turn + 1}年
      </div>
      <button
        type="button"
        className="btn-turn"
        disabled={ended}
        title="结束本回合，进入下一年的结算（快捷键：空格）"
        onClick={() => dispatch({ kind: 'endTurn' })}
      >
        {ended ? '终局' : '结束回合'}
      </button>
    </footer>
  )
}
