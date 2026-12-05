import { describe, expect, it } from 'vitest'
import { filterAndSortRoster, type RosterRow } from '@/ui/components/rosterSort'

const rows: RosterRow[] = [
  { id: 'a', name: '云舟', realm: '金丹中期', power: 450, rank: 5 },
  { id: 'b', name: '沈璧', realm: '练气初期', power: 10, rank: 0 },
  { id: 'c', name: '顾清', realm: '元婴初期', power: 1875, rank: 9 },
  { id: 'd', name: '白珩', realm: '金丹初期', power: 300, rank: 3 },
]

describe('驻军名册排序与搜索', () => {
  it('默认按战力从高到低', () => {
    const sorted = filterAndSortRoster(rows, '', 'power')
    expect(sorted.map((row) => row.name)).toEqual(['顾清', '云舟', '白珩', '沈璧'])
  })

  it('按境界从高到低，境界相同时战力高者在前', () => {
    const sorted = filterAndSortRoster(rows, '', 'realm')
    expect(sorted.map((row) => row.name)).toEqual(['顾清', '云舟', '白珩', '沈璧'])
  })

  it('按姓名排序不修改原数组', () => {
    const before = rows.map((row) => row.id)
    const sorted = filterAndSortRoster(rows, '', 'name')
    expect(sorted).not.toBe(rows)
    expect(rows.map((row) => row.id)).toEqual(before)
    expect(sorted.map((row) => row.name)).toEqual(['白珩', '顾清', '沈璧', '云舟'])
  })

  it('按姓名或境界过滤，空结果返回空数组', () => {
    expect(filterAndSortRoster(rows, '云舟', 'power')).toHaveLength(1)
    expect(filterAndSortRoster(rows, '金丹', 'power').map((row) => row.name)).toEqual(['云舟', '白珩'])
    expect(filterAndSortRoster(rows, '  金丹  ', 'power')).toHaveLength(2)
    expect(filterAndSortRoster(rows, '不存在', 'power')).toEqual([])
  })
})
