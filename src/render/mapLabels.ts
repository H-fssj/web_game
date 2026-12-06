/**
 * 地图节点名称牌的布局计算。
 *
 * 地图上有三类节点：城池 / 秘境 / 资源点。每个节点都要有「类型图标 + 名字」，
 * 不能只留一个没有名字的记号。格子很密，名称牌必须互相避让，因此把排布算法
 * 独立成纯函数：不做 DOM 依赖，可以在 Node 里单测，也方便以后换渲染器。
 *
 * 排布规则：
 * 1. 优先级 城池 > 秘境 > 资源点，先安排的先选位置；
 * 2. 每个名称牌依次尝试「下 / 上 / 右 / 左」与四个斜角位，取第一个不冲突的；
 * 3. 冲突对象包括已放置的名称牌，以及**任何**节点的图标（低优先级的资源点也不能被名字压住）；
 * 4. 位置都被占时宁可不画（返回结果里没有该节点），也不覆盖别人的图标；
 * 5. 传入可见范围时，优先选择完整落在范围内的位置，减少边缘裁切。
 */

export type MapNodeKind = 'city' | 'dungeon' | 'site'

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/** 一个待排布的名称牌；x/y 是节点图标中心，width/height 由渲染层按字号估算 */
export interface MapLabelInput {
  id: string
  kind: MapNodeKind
  x: number
  y: number
  /** 图标半径：名称牌不能压住图标本身 */
  markerR: number
  width: number
  height: number
}

export type LabelSide = 'below' | 'above' | 'right' | 'left' | 'below-right' | 'below-left' | 'above-right' | 'above-left'

export interface MapLabelPlacement {
  id: string
  kind: MapNodeKind
  side: LabelSide
  rect: Rect
}

const PRIORITY: Record<MapNodeKind, number> = { city: 3, dungeon: 2, site: 1 }
/** 名称牌与图标之间的空隙 */
const GAP = 2
/** 名称牌之间额外留白，避免字体描边互相压住 */
const COLLISION_PAD = 0.75

export function estimateTextWidth(text: string, fontSize: number): number {
  let units = 0
  for (const char of text) units += isWide(char) ? 1 : 0.56
  return units * fontSize
}

function isWide(char: string): boolean {
  const code = char.codePointAt(0) ?? 0
  return (
    (code >= 0x2e80 && code <= 0x9fff) || // CJK 部首、假名、汉字
    (code >= 0xac00 && code <= 0xd7af) || // 谚文
    (code >= 0xf900 && code <= 0xfaff) || // 兼容汉字
    (code >= 0xfe30 && code <= 0xfe4f) || // 竖排标点
    (code >= 0xff00 && code <= 0xff60) // 全角符号
  )
}

export function rectsOverlap(a: Rect, b: Rect, pad = 0): boolean {
  return (
    a.x < b.x + b.w + pad &&
    b.x < a.x + a.w + pad &&
    a.y < b.y + b.h + pad &&
    b.y < a.y + a.h + pad
  )
}

function markerRect(input: MapLabelInput): Rect {
  const r = Math.max(0, input.markerR)
  return { x: input.x - r, y: input.y - r, w: r * 2, h: r * 2 }
}

function candidates(input: MapLabelInput): Array<{ side: LabelSide; rect: Rect }> {
  const { x, y, width: w, height: h, markerR: r } = input
  const cx = x - w / 2
  const cy = y - h / 2
  const diag = r * 0.8 + GAP
  return [
    { side: 'below', rect: { x: cx, y: y + r + GAP, w, h } },
    { side: 'above', rect: { x: cx, y: y - r - GAP - h, w, h } },
    { side: 'right', rect: { x: x + r + GAP, y: cy, w, h } },
    { side: 'left', rect: { x: x - r - GAP - w, y: cy, w, h } },
    // 斜角位只在前四个都放不下时才会用到，专门救密集角落里的节点
    { side: 'below-right', rect: { x: x + diag, y: y + diag, w, h } },
    { side: 'below-left', rect: { x: x - diag - w, y: y + diag, w, h } },
    { side: 'above-right', rect: { x: x + diag, y: y - diag - h, w, h } },
    { side: 'above-left', rect: { x: x - diag - w, y: y - diag - h, w, h } },
  ]
}

/** 可见范围（地图像素坐标）；名称牌优先放在这个范围里，避免被视口裁掉 */
export interface MapBounds {
  x: number
  y: number
  width: number
  height: number
}

function insideBounds(rect: Rect, bounds?: MapBounds): boolean {
  if (!bounds) return true
  return rect.x >= bounds.x && rect.y >= bounds.y && rect.x + rect.w <= bounds.x + bounds.width && rect.y + rect.h <= bounds.y + bounds.height
}

/**
 * 计算所有名称牌的位置。
 * 传入 bounds（当前可见 viewBox）时，优先选择完整落在可见范围内的位置，避免边缘上的名字被裁掉。
 * 返回结果只含「放得下」的节点；调用方按 id 取用即可。
 */
export function layoutMapLabels(inputs: MapLabelInput[], bounds?: MapBounds): MapLabelPlacement[] {
  const ordered = inputs
    .filter((input) => input.width > 0 && input.height > 0)
    .slice()
    .sort((a, b) => PRIORITY[b.kind] - PRIORITY[a.kind] || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))

  const placed: MapLabelPlacement[] = []
  for (const input of ordered) {
    // 任何节点的图标都不能被名字压住：宁可少一个名字，也不让地图上出现「看不见的点」
    const obstacles = ordered.filter((other) => other.id !== input.id).map(markerRect)

    const candidateList = candidates(input)
    const orderedCandidates = bounds
      ? candidateList.filter((item) => insideBounds(item.rect, bounds)).concat(candidateList.filter((item) => !insideBounds(item.rect, bounds)))
      : candidateList
    for (const candidate of orderedCandidates) {
      const hitsLabel = placed.some((other) => rectsOverlap(candidate.rect, other.rect, COLLISION_PAD))
      if (hitsLabel) continue
      const hitsMarker = obstacles.some((marker) => rectsOverlap(candidate.rect, marker, COLLISION_PAD))
      if (hitsMarker) continue
      placed.push({ id: input.id, kind: input.kind, side: candidate.side, rect: candidate.rect })
      break
    }
  }
  return placed
}