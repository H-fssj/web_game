/** 势力列表：右栏「天下形势」与左栏「诸方势力」共用同一套搜索 / 排序 / 定高滚动 */
import { fmtInt } from '../../core/format'
import { stanceName, type FactionOverviewRow } from '../../core/selectors'
import { FilterList } from './FilterList'
import { compareZh, type ListSort } from './listFilter'

function byName(a: FactionOverviewRow, b: FactionOverviewRow): number {
  return compareZh(a.name, b.name)
}

const CITIES_SORT: ListSort<FactionOverviewRow> = {
  key: 'cities',
  label: '城池',
  compare: (a, b) =>
    b.cities - a.cities || Number(b.isPlayer) - Number(a.isPlayer) || b.power - a.power || byName(a, b),
}
const POWER_SORT: ListSort<FactionOverviewRow> = {
  key: 'power',
  label: '战力',
  compare: (a, b) => b.power - a.power || b.cities - a.cities || byName(a, b),
}
const NAME_SORT: ListSort<FactionOverviewRow> = { key: 'name', label: '名称', compare: byName }

const OVERVIEW_SORTS: readonly ListSort<FactionOverviewRow>[] = [CITIES_SORT, POWER_SORT, NAME_SORT]
const STANCE_SORTS: readonly ListSort<FactionOverviewRow>[] = [
  CITIES_SORT,
  POWER_SORT,
  {
    key: 'relation',
    label: '关系',
    compare: (a, b) => b.relation - a.relation || b.cities - a.cities || byName(a, b),
  },
  NAME_SORT,
]

function rowText(row: FactionOverviewRow): string {
  return [
    row.name,
    row.isPlayer ? '你 本宗' : '',
    stanceName(row.stance),
    row.cities + ' 城',
    fmtInt(row.power),
  ].join(' ')
}

export function FactionList(props: {
  rows: FactionOverviewRow[]
  /** overview：城数 + 战力；stance：态度 + 关系 + 城数（左栏窄版） */
  variant?: 'overview' | 'stance'
  maxHeight?: number
  tools?: boolean
}) {
  const variant = props.variant ?? 'overview'
  return (
    <FilterList
      rows={props.rows}
      rowId={(row) => row.factionId}
      rowText={rowText}
      sorts={variant === 'stance' ? STANCE_SORTS : OVERVIEW_SORTS}
      defaultSort="cities"
      unit="家"
      searchPlaceholder="搜索势力 / 态度"
      empty="暂无势力"
      noMatch="没有匹配的势力"
      maxHeight={props.maxHeight ?? (variant === 'stance' ? 170 : 220)}
      tools={props.tools}
      renderRow={(row) => {
        const relation = (row.relation > 0 ? '+' : '') + Math.round(row.relation)
        const detail =
          row.name +
          ' · ' +
          (row.isPlayer ? '本宗' : stanceName(row.stance)) +
          ' · 关系 ' +
          relation +
          ' · ' +
          row.cities +
          ' 城 · 战力 ' +
          fmtInt(row.power)
        return (
          <div className="faction-row" title={detail}>
            <span className="flag" style={{ background: row.color }} />
            <b>
              {row.name}
              {row.isPlayer ? <em className="faction-you">你</em> : null}
            </b>
            <span>
              {variant === 'stance'
                ? row.isPlayer
                  ? '本宗 · ' + row.cities + ' 城'
                  : stanceName(row.stance) + ' · ' + relation + ' · ' + row.cities + ' 城'
                : row.cities + ' 城 · ' + fmtInt(row.power)}
            </span>
          </div>
        )
      }}
    />
  )
}


