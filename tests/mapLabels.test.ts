import { describe, expect, it } from 'vitest'
import {
  estimateTextWidth,
  layoutMapLabels,
  rectsOverlap,
  type MapLabelInput,
  type MapNodeKind,
} from '../src/render/mapLabels'

function make(id: string, kind: MapNodeKind, x: number, y: number, extra: Partial<MapLabelInput> = {}): MapLabelInput {
  return { id, kind, x, y, markerR: 6, width: 40, height: 12, ...extra }
}

function markerBox(input: MapLabelInput) {
  return { x: input.x - input.markerR, y: input.y - input.markerR, w: input.markerR * 2, h: input.markerR * 2 }
}

describe('REQ-F-058 · 地图节点标识', () => {
  it('T-MAP-01 估宽：中文按全角、拉丁按半角', () => {
    expect(estimateTextWidth('火狱', 10)).toBeCloseTo(20)
    expect(estimateTextWidth('ABC', 10)).toBeCloseTo(16.8)
    expect(estimateTextWidth('火狱', 10)).toBeGreaterThan(estimateTextWidth('AB', 10))
  })

  it('T-MAP-02 三类节点同名同格：城池先拿到位置，资源点被让开或省略', () => {
    const inputs = [
      make('site', 'site', 100, 100),
      make('dungeon', 'dungeon', 100, 100),
      make('city', 'city', 100, 100),
    ]
    const placed = layoutMapLabels(inputs)
    expect(placed[0].id).toBe('city')
    expect(placed.map((item) => item.id)).toContain('dungeon')
  })

  it('T-MAP-03 名称牌互不重叠，也不压住任何节点的图标', () => {
    const inputs = [
      make('c1', 'city', 60, 60),
      make('c2', 'city', 100, 60),
      make('d1', 'dungeon', 80, 90),
      make('s1', 'site', 120, 90),
      make('s2', 'site', 40, 90),
    ]
    const placed = layoutMapLabels(inputs)
    expect(placed.length).toBeGreaterThan(0)
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        expect(rectsOverlap(placed[i].rect, placed[j].rect)).toBe(false)
      }
    }
    for (const item of placed) {
      const source = inputs.find((input) => input.id === item.id)
      if (!source) continue
      expect(rectsOverlap(item.rect, markerBox(source), 0.5)).toBe(false)
      for (const other of inputs) {
        const priority = other.kind === 'city' ? 3 : other.kind === 'dungeon' ? 2 : 1
        const ownPriority = source.kind === 'city' ? 3 : source.kind === 'dungeon' ? 2 : 1
        if (priority >= ownPriority) {
          expect(rectsOverlap(item.rect, markerBox(other), 0.5)).toBe(false)
        }
      }
    }
  })

  it('T-MAP-04 密集网格下所有结果仍不重叠', () => {
    const inputs: MapLabelInput[] = []
    for (let row = 0; row < 6; row++) {
      for (let col = 0; col < 8; col++) {
        inputs.push(make('s' + row + '-' + col, 'site', 40 + col * 14, 40 + row * 12))
      }
    }
    const placed = layoutMapLabels(inputs)
    expect(placed.length).toBeGreaterThan(0)
    expect(placed.length).toBeLessThanOrEqual(inputs.length)
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        expect(rectsOverlap(placed[i].rect, placed[j].rect)).toBe(false)
      }
    }
  })

  it('T-MAP-05 同一份输入总是得到同一份结果（确定性）', () => {
    const inputs = [make('b', 'dungeon', 50, 50), make('a', 'city', 50, 50), make('c', 'site', 50, 50)]
    expect(layoutMapLabels(inputs)).toEqual(layoutMapLabels(inputs.slice().reverse()))
  })

  it('T-MAP-06 可见范围放不下时，优先换到范围内的方向', () => {
    const placed = layoutMapLabels([make('n', 'site', 50, 95, { markerR: 4, height: 10 })], {
      x: 0,
      y: 0,
      width: 100,
      height: 100,
    })
    expect(placed).toHaveLength(1)
    expect(placed[0].side).toBe('above')
    expect(placed[0].rect.y + placed[0].rect.h).toBeLessThanOrEqual(100)
  })

  it('T-MAP-07 四个正方向都被占时，退到斜角位也不空着', () => {
    const target = make('a', 'site', 100, 100, { markerR: 4, width: 30, height: 10 })
    const blockers = [
      make('b', 'site', 100, 88, { markerR: 3, width: 1, height: 1 }),
      make('c', 'site', 100, 112, { markerR: 3, width: 1, height: 1 }),
      make('d', 'site', 88, 100, { markerR: 3, width: 1, height: 1 }),
      make('e', 'site', 112, 100, { markerR: 3, width: 1, height: 1 }),
    ]
    const placed = layoutMapLabels([target, ...blockers])
    const own = placed.find((item) => item.id === 'a')
    expect(own).toBeDefined()
    expect(own!.side).toContain('-')
    for (const other of placed) {
      if (other.id === 'a') continue
      expect(rectsOverlap(own!.rect, other.rect)).toBe(false)
    }
  })

  it('T-MAP-08 尺寸为 0 的名称牌直接跳过，不占位', () => {
    const placed = layoutMapLabels([make('empty', 'city', 50, 50, { width: 0, height: 0 }), make('ok', 'site', 50, 54)])
    expect(placed.map((item) => item.id)).toEqual(['ok'])
  })
})