/** 纪事列表：搜索 + 最新/最早排序 + 定高滚动，右栏「事件」页复用 */
import type { GameState, LogEntry } from '../../core/types'
import { FilterList } from './FilterList'
import type { ListSort } from './listFilter'

/** 只渲染最近若干条，避免长局几千条纪事拖慢回合结算 */
export const EVENT_LIMIT = 200

interface EventRow {
  id: number
  entry: LogEntry
}

const SORTS: readonly ListSort<EventRow>[] = [
  {
    key: 'latest',
    label: '最新',
    compare: (a, b) => b.entry.turn - a.entry.turn || b.entry.id - a.entry.id,
  },
  {
    key: 'earliest',
    label: '最早',
    compare: (a, b) => a.entry.turn - b.entry.turn || a.entry.id - b.entry.id,
  },
]

export function EventList(props: { game: GameState; maxHeight?: number }) {
  const rows: EventRow[] = props.game.log
    .slice(-EVENT_LIMIT)
    .map((entry) => ({ id: entry.id, entry }))

  return (
    <FilterList
      rows={rows}
      rowId={(row) => String(row.id)}
      rowText={(row) =>
        [row.entry.text, '天元' + row.entry.year + '年', '第 ' + row.entry.turn + ' 回合'].join(' ')
      }
      sorts={SORTS}
      defaultSort="latest"
      unit="条"
      searchPlaceholder="搜索纪事"
      empty="暂无纪事"
      noMatch="没有匹配的纪事"
      maxHeight={props.maxHeight ?? 360}
      renderRow={(row) => (
        <div className="listitem" title={row.entry.text}>
          <span
            className={'dot ' + (row.entry.kind === 'bad' ? 'r' : row.entry.kind === 'good' ? 'g' : '')}
          />
          <span className="txt">
            {row.entry.text}
            <span className="sub">
              天元{row.entry.year}年 · 第 {row.entry.turn} 回合
            </span>
          </span>
        </div>
      )}
    />
  )
}
