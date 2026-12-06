import { describe, expect, it } from 'vitest'
import { filterAndSortList, type ListSort } from '@/ui/components/listFilter'

interface Row {
  id: string
  name: string
  power: number
  rank: number
}

const rows: Row[] = [
  { id: 'a', name: '云舟', power: 450, rank: 5 },
  { id: 'b', name: '沈璧', power: 10, rank: 0 },
  { id: 'c', name: '顾清', power: 1875, rank: 9 },
  { id: 'd', name: '白珩', power: 300, rank: 3 },
]

const sorts: readonly ListSort<Row>[] = [
  { key: 'power', label: '战力', compare: (a, b) => b.power - a.power || b.rank - a.rank },
  { key: 'name', label: '名称', compare: (a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN') },
]

const textOf = (row: Row) => row.name + ' ' + (row.rank >= 5 ? '金丹' : '练气')

describe('通用列表过滤与排序', () => {
  it('空关键词返回全部，按第一个排序项降序，且不修改入参', () => {
    const before = rows.map((row) => row.id)
    const sorted = filterAndSortList(rows, { keyword: '', sort: 'power', textOf, sorts })
    expect(sorted.map((row) => row.name)).toEqual(['顾清', '云舟', '白珩', '沈璧'])
    expect(sorted).not.toBe(rows)
    expect(rows.map((row) => row.id)).toEqual(before)
  })

  it('关键词去首尾空格后匹配任意字段，空结果返回空数组', () => {
    expect(filterAndSortList(rows, { keyword: '  金丹  ', sort: 'power', textOf, sorts }).map((row) => row.name)).toEqual([
      '顾清',
      '云舟',
    ])
    expect(filterAndSortList(rows, { keyword: '不存在', sort: 'power', textOf, sorts })).toEqual([])
  })

  it('按名称排序使用中文排序规则', () => {
    const sorted = filterAndSortList(rows, { keyword: '', sort: 'name', textOf, sorts })
    expect(sorted.map((row) => row.name)).toEqual(['白珩', '顾清', '沈璧', '云舟'])
  })

  it('排序键不存在时退回第一个排序项', () => {
    const sorted = filterAndSortList(rows, { keyword: '', sort: 'missing', textOf, sorts })
    expect(sorted.map((row) => row.name)).toEqual(['顾清', '云舟', '白珩', '沈璧'])
  })
})

