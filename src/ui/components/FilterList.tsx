/** 通用定高列表：搜索 + 排序 + 列表内滚动 + 底部渐隐。驻军、势力、城池、纪事共用。 */
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { filterAndSortList, type ListSort } from './listFilter'

export interface FilterListProps<T> {
  rows: readonly T[]
  rowId: (row: T) => string
  /** 每行参与搜索的文本；名称、境界、态度、说明等都可以拼进来 */
  rowText: (row: T) => string
  renderRow: (row: T) => ReactNode
  sorts: readonly ListSort<T>[]
  defaultSort: string
  /** 计数单位：人 / 家 / 座 / 条 / 项 */
  unit: string
  searchPlaceholder?: string
  empty?: ReactNode
  noMatch?: ReactNode
  /** 列表最大高度（px） */
  maxHeight?: number
  className?: string
  /** 行数很少时可以不显示搜索/排序，仍保留溢出滚动 */
  tools?: boolean
}

export function FilterList<T>(props: FilterListProps<T>) {
  const [query, setQuery] = useState('')
  const [sortKey, setSortKey] = useState(props.defaultSort)
  const [more, setMore] = useState(false)
  const [overflowing, setOverflowing] = useState(false)
  const bodyRef = useRef<HTMLDivElement>(null)
  const tools = props.tools ?? true

  const keyword = query.trim()
  const shown = filterAndSortList(props.rows, {
    keyword,
    sort: sortKey,
    textOf: props.rowText,
    sorts: props.sorts,
  })

  // 内容超出可视高度时，底部渐隐提示还能继续往下滚
  useEffect(() => {
    const node = bodyRef.current
    if (!node) return
    const sync = () => {
      const gap = node.scrollHeight - node.clientHeight
      setOverflowing(gap > 4)
      setMore(gap - node.scrollTop > 4)
    }
    sync()
    node.addEventListener('scroll', sync, { passive: true })
    window.addEventListener('resize', sync)
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(sync)
    if (observer) {
      observer.observe(node)
      if (node.firstElementChild) observer.observe(node.firstElementChild)
    }
    return () => {
      node.removeEventListener('scroll', sync)
      window.removeEventListener('resize', sync)
      observer?.disconnect()
    }
  }, [shown.length, props.maxHeight])

  // 换搜索词或排序后回到顶部，避免停在旧位置
  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0
  }, [keyword, sortKey])

  if (props.rows.length === 0) return <div className="empty">{props.empty ?? '暂无数据'}</div>

  return (
    <div className={'filterlist' + (props.className ? ' ' + props.className : '')}>
      {tools ? (
        <div className="filterlist-tools">
          <input
            className="filterlist-search"
            type="search"
            value={query}
            placeholder={props.searchPlaceholder ?? '搜索'}
            aria-label={props.searchPlaceholder ?? '搜索'}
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
            className="filterlist-sort"
            value={sortKey}
            title={'排序：按' + (props.sorts.find((entry) => entry.key === sortKey)?.label ?? '')}
            aria-label="排序方式"
            onChange={(event) => setSortKey(event.target.value)}
          >
            {props.sorts.map((entry) => (
              <option key={entry.key} value={entry.key}>
                按{entry.label}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      <div
        className={'filterlist-body scroll' + (more ? ' more' : '')}
        ref={bodyRef}
        style={{ maxHeight: props.maxHeight ?? 190 }}
      >
        {shown.map((row) => (
          <Fragment key={props.rowId(row)}>{props.renderRow(row)}</Fragment>
        ))}
        {shown.length === 0 ? <div className="empty">{props.noMatch ?? '没有匹配的结果'}</div> : null}
      </div>
      {keyword ? (
        <div className="filterlist-count">
          命中 {shown.length} / {props.rows.length} {props.unit}
        </div>
      ) : overflowing ? (
        <div className="filterlist-count">
          共 {shown.length} {props.unit} · 列表内滚动
        </div>
      ) : null}
    </div>
  )
}
