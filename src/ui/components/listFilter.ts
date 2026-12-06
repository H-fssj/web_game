/** 通用列表的过滤与排序：与具体行类型解耦，驻军 / 势力 / 城池 / 纪事共用一套语义 */

export interface ListSort<T> {
  key: string
  /** 排序下拉里显示在「按」之后，如「战力」「城池」「最新」 */
  label: string
  compare: (a: T, b: T) => number
}

export interface ListQuery<T> {
  keyword: string
  sort: string
  /** 每行参与搜索的文本，调用方把名称、状态、说明等拼进来 */
  textOf: (row: T) => string
  sorts: readonly ListSort<T>[]
}

/**
 * 过滤 + 排序。关键词去首尾空格、忽略大小写；空关键词返回全部。
 * 结果总是新数组，不修改入参；排序键找不到时退回第一个排序项。
 */
export function filterAndSortList<T>(rows: readonly T[], query: ListQuery<T>): T[] {
  const text = query.keyword.trim().toLowerCase()
  const filtered = text ? rows.filter((row) => query.textOf(row).toLowerCase().includes(text)) : rows
  const spec = query.sorts.find((entry) => entry.key === query.sort) ?? query.sorts[0]
  const list = [...filtered]
  if (spec) list.sort(spec.compare)
  return list
}

/** 中文名称排序的唯一入口，避免各列表的 locale 参数不一致 */
export function compareZh(a: string, b: string): number {
  return a.localeCompare(b, 'zh-Hans-CN')
}
