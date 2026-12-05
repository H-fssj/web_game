/** 弟子名册：搜索 + 排序 + 定高滚动，驻军人多时也不会把面板撑长 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { charPower } from '../../core/selectors'
import { realmLabel } from '../../core/data/realms'
import { fmtInt } from '../../core/format'
import type { Character, GameState } from '../../core/types'
import { UnitLine } from './Basics'
import { ROSTER_SORT_LABEL, filterAndSortRoster, type RosterRow, type RosterSort } from './rosterSort'

/** 把城中修士转成名册行，保证左右两处列表口径一致 */
export function rosterRowsOf(game: GameState, characters: Character[]): RosterRow[] {
  return characters.map((character) => ({
    id: character.id,
    name: character.name,
    realm: realmLabel(character.realm, character.stage),
    power: charPower(game, character),
    rank: character.realm * 3 + character.stage,
  }))
}

export function CharacterRoster(props: {
  rows: RosterRow[]
  onPick: (id: string) => void
  empty?: ReactNode
  /** 列表最大高度（px），默认约 5 行 */
  maxHeight?: number
}) {
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<RosterSort>('power')
  const keyword = query.trim()
  const listRef = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState(false)
  const [overflowing, setOverflowing] = useState(false)

  const shown = useMemo(() => filterAndSortRoster(props.rows, keyword, sort), [props.rows, keyword, sort])

  // 列表超出可视高度时，底部渐隐提示还能继续往下滚
  useEffect(() => {
    const node = listRef.current
    if (!node) return
    const sync = () => {
      const gap = node.scrollHeight - node.clientHeight
      setOverflowing(gap > 4)
      setMore(gap - node.scrollTop > 4)
    }
    sync()
    node.addEventListener('scroll', sync, { passive: true })
    window.addEventListener('resize', sync)
    return () => {
      node.removeEventListener('scroll', sync)
      window.removeEventListener('resize', sync)
    }
  }, [shown.length])

  // 换搜索词或排序后回到顶部，避免停在旧位置
  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = 0
  }, [keyword, sort])

  if (props.rows.length === 0) return <div className="empty">{props.empty ?? '暂无弟子'}</div>

  return (
    <div className="roster">
      <div className="roster-tools">
        <input
          className="roster-search"
          type="search"
          value={query}
          placeholder="搜索姓名 / 境界"
          aria-label="搜索弟子"
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            // 有内容时 Esc 先清空搜索，再按一次才关面板
            if (event.key === 'Escape' && query) {
              event.stopPropagation()
              setQuery('')
            }
          }}
        />
        <select
          className="roster-sort"
          value={sort}
          title={'排序：按' + ROSTER_SORT_LABEL[sort]}
          aria-label="排序方式"
          onChange={(event) => setSort(event.target.value as RosterSort)}
        >
          {(Object.keys(ROSTER_SORT_LABEL) as RosterSort[]).map((key) => (
            <option key={key} value={key}>
              按{ROSTER_SORT_LABEL[key]}
            </option>
          ))}
        </select>
      </div>
      <div
        className={'roster-list scroll' + (more ? ' more' : '')}
        ref={listRef}
        style={{ maxHeight: props.maxHeight ?? 190 }}
      >
        {shown.map((row) => (
          <UnitLine
            key={row.id}
            name={row.name}
            realm={row.realm}
            power={fmtInt(row.power)}
            badge={row.name.slice(0, 1)}
            onClick={() => props.onPick(row.id)}
          />
        ))}
        {shown.length === 0 ? <div className="empty">没有匹配的弟子</div> : null}
      </div>
      {keyword ? (
        <div className="roster-count">
          命中 {shown.length} / {props.rows.length} 人
        </div>
      ) : overflowing ? (
        <div className="roster-count">共 {shown.length} 人 · 列表内滚动</div>
      ) : null}
    </div>
  )
}
