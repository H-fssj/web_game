/** 驻军名册的过滤与排序：纯函数，单独放一处便于单测与复用 */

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

export const ROSTER_SORT_LABEL: Record<RosterSort, string> = { power: '战力', realm: '境界', name: '姓名' }

/** 关键词同时匹配姓名与境界；空关键词返回全部。结果不修改入参。 */
export function filterAndSortRoster(rows: RosterRow[], keyword: string, sort: RosterSort): RosterRow[] {
  const text = keyword.trim()
  const filtered = text ? rows.filter((row) => row.name.includes(text) || row.realm.includes(text)) : rows
  const list = [...filtered]
  if (sort === 'power') list.sort((a, b) => b.power - a.power || b.rank - a.rank)
  else if (sort === 'realm') list.sort((a, b) => b.rank - a.rank || b.power - a.power)
  else list.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'))
  return list
}
