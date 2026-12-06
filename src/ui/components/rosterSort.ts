/** 驻军名册的过滤与排序：具体规则在此声明，通用逻辑复用 listFilter */
import { compareZh, filterAndSortList, type ListSort } from './listFilter'

export interface RosterRow {
  id: string
  name: string
  /** 已格式化的境界，如「金丹中期」 */
  realm: string
  power: number
  /** 排序用：境界越高数值越大（realm * 3 + stage） */
  rank: number
}

export type RosterSort = 'power' | 'realm' | 'name'

export const ROSTER_SORTS: readonly ListSort<RosterRow>[] = [
  {
    key: 'power',
    label: '战力',
    compare: (a, b) => b.power - a.power || b.rank - a.rank,
  },
  {
    key: 'realm',
    label: '境界',
    compare: (a, b) => b.rank - a.rank || b.power - a.power,
  },
  {
    key: 'name',
    label: '姓名',
    compare: (a, b) => compareZh(a.name, b.name),
  },
]

/** 关键词同时匹配姓名与境界；空关键词返回全部。结果不修改入参。 */
export function filterAndSortRoster(rows: readonly RosterRow[], keyword: string, sort: RosterSort): RosterRow[] {
  return filterAndSortList(rows, {
    keyword,
    sort,
    textOf: (row) => row.name + ' ' + row.realm,
    sorts: ROSTER_SORTS,
  })
}
