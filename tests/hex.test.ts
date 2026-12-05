import { describe, expect, it } from 'vitest'
import { hexDistance, hexesWithin, hexLine, hexNeighbors, hexPolygonPoints, hexToPixel } from '@/core/hex'

describe('六边形网格', () => {
  it('距离对称且自身为 0', () => {
    const a = { c: 3, r: 4 }
    const b = { c: 9, r: 2 }
    expect(hexDistance(a, a)).toBe(0)
    expect(hexDistance(a, b)).toBe(hexDistance(b, a))
    expect(hexDistance(a, b)).toBeGreaterThan(0)
  })

  it('邻居 6 个，且距离都是 1', () => {
    const center = { c: 5, r: 7 }
    const neighbors = hexNeighbors(center)
    expect(neighbors).toHaveLength(6)
    for (const neighbor of neighbors) expect(hexDistance(center, neighbor)).toBe(1)
  })

  it('半径内的格子数量符合 3r(r+1)+1', () => {
    const center = { c: 10, r: 10 }
    expect(hexesWithin(center, 0)).toHaveLength(1)
    expect(hexesWithin(center, 1)).toHaveLength(7)
    expect(hexesWithin(center, 2)).toHaveLength(19)
  })

  it('直线插值首尾正确且每一步相邻', () => {
    const from = { c: 2, r: 3 }
    const to = { c: 9, r: 14 }
    const line = hexLine(from, to)
    expect(line[0]).toEqual(from)
    expect(line[line.length - 1]).toEqual(to)
    expect(line).toHaveLength(hexDistance(from, to) + 1)
    for (let i = 1; i < line.length; i++) {
      expect(hexDistance(line[i - 1], line[i])).toBe(1)
    }
  })

  it('像素坐标与多边形点串稳定', () => {
    const point = hexToPixel({ c: 3, r: 2 }, 20)
    expect(point.x).toBeCloseTo(20 * Math.sqrt(3) * 3, 6)
    expect(point.y).toBeCloseTo(60, 6)
    const points = hexPolygonPoints(point, 20)
    expect(points.split(' ')).toHaveLength(6)
  })
})
