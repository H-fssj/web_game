/** 底栏：最近纪事、回合信息、结束回合 */
import { useGameStore } from '../../store/gameStore'

export function BottomBar() {
  const game = useGameStore((state) => state.game)
  const dispatch = useGameStore((state) => state.dispatch)
  const recent = game.log.slice(-3)
  const ended = game.status !== 'playing'

  return (
    <footer className="bottombar">
      <div className="log">
        {recent.map((entry) => (
          <div key={entry.id} className={'kind-' + entry.kind}>
            <b>{entry.year}年</b>
            {entry.text}
          </div>
        ))}
        {recent.length === 0 ? <div className="muted">青岚大陆一片寂静。</div> : null}
      </div>
      <div className="turninfo">
        回合 <b>{game.turn}</b> / {game.maxTurns}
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
