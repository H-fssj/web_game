/**
 * 随机事件表。加事件 = 加一条数据 + 组合已有 effect 类型，不需要改结算代码。
 * 文本只描述情境，具体数值由 effects 结算，日志会附上结果。
 */
import type { LogKind } from '../types'

export type EventEffect =
  | { kind: 'resource'; resource: 'stone' | 'food'; min: number; max: number }
  | { kind: 'materials'; tier: number; min: number; max: number }
  | { kind: 'population'; scope: 'random' | 'all'; pct: number }
  | { kind: 'loyalty'; scope: 'random' | 'all'; amount: number }
  | { kind: 'culture'; amount: number }
  | { kind: 'militia'; scope: 'random' | 'all'; pct: number }
  | { kind: 'offer' }

export interface EventDef {
  id: string
  title: string
  kind: LogKind
  weight: number
  /** 最早可触发的回合 */
  minTurn: number
  /** 一局最多触发次数 */
  maxTimes: number
  text: string
  effects: EventEffect[]
}

export const EVENTS: EventDef[] = [
  {
    id: 'spirit_vein',
    title: '灵脉涌现',
    kind: 'good',
    weight: 10,
    minTurn: 3,
    maxTimes: 5,
    text: '地脉深处传来龙吟，一股精纯灵气自山腹涌出，灵石矿脉随之暴涨。',
    effects: [
      { kind: 'resource', resource: 'stone', min: 800, max: 1600 },
      { kind: 'materials', tier: 1, min: 1, max: 2 },
    ],
  },
  {
    id: 'spring_flood',
    title: '春汛',
    kind: 'bad',
    weight: 8,
    minTurn: 2,
    maxTimes: 4,
    text: '江水上岸，沿岸粮田尽没，粮仓告急。',
    effects: [{ kind: 'resource', resource: 'food', min: -2200, max: -1000 }],
  },
  {
    id: 'beast_raid',
    title: '妖兽袭城',
    kind: 'bad',
    weight: 7,
    minTurn: 5,
    maxTimes: 4,
    text: '荒原兽群越境，城外村落被踏平，守备营死伤惨重。',
    effects: [
      { kind: 'population', scope: 'random', pct: -0.05 },
      { kind: 'militia', scope: 'random', pct: -0.15 },
      { kind: 'loyalty', scope: 'random', amount: -4 },
    ],
  },
  {
    id: 'wandering_cultivator',
    title: '散修来投',
    kind: 'good',
    weight: 9,
    minTurn: 4,
    maxTimes: 6,
    text: '一名散修慕名而来，愿入宗门，只求一处安身之所。',
    effects: [{ kind: 'offer' }],
  },
  {
    id: 'relic_ruins',
    title: '秘境余波',
    kind: 'good',
    weight: 6,
    minTurn: 12,
    maxTimes: 3,
    text: '北境秘境崩解，余地散落四方，门下弟子拾得若干珍材。',
    effects: [{ kind: 'materials', tier: 2, min: 1, max: 2 }],
  },
  {
    id: 'enemy_preach',
    title: '敌国传教',
    kind: 'bad',
    weight: 7,
    minTurn: 6,
    maxTimes: 5,
    text: '赤霄阁遣人入城传教，暗中收买本地家族，民心浮动。',
    effects: [{ kind: 'loyalty', scope: 'all', amount: -3 }],
  },
  {
    id: 'spirit_rain',
    title: '天降灵雨',
    kind: 'good',
    weight: 7,
    minTurn: 3,
    maxTimes: 5,
    text: '一场灵雨落了三日，草木疯长，弟子们困在瓶颈的修为竟有松动。',
    effects: [
      { kind: 'culture', amount: 220 },
      { kind: 'resource', resource: 'food', min: 800, max: 1600 },
    ],
  },
  {
    id: 'plague',
    title: '时疫',
    kind: 'bad',
    weight: 6,
    minTurn: 8,
    maxTimes: 3,
    text: '瘟疫自南境蔓延，城中十室九闭，人心惶惶。',
    effects: [
      { kind: 'population', scope: 'all', pct: -0.03 },
      { kind: 'loyalty', scope: 'all', amount: -2 },
    ],
  },
  {
    id: 'caravan',
    title: '商队来访',
    kind: 'good',
    weight: 9,
    minTurn: 2,
    maxTimes: 6,
    text: '远道而来的商队带来西域奇珍，集市一时人声鼎沸。',
    effects: [
      { kind: 'resource', resource: 'stone', min: 500, max: 1000 },
      { kind: 'resource', resource: 'food', min: 600, max: 1200 },
    ],
  },
  {
    id: 'dao_assembly',
    title: '论道大会',
    kind: 'good',
    weight: 5,
    minTurn: 15,
    maxTimes: 2,
    text: '东域诸宗齐聚天枢峰下论道，青玄宗声望大振，弟子们亦有领悟。',
    effects: [
      { kind: 'culture', amount: 360 },
      { kind: 'loyalty', scope: 'all', amount: 2 },
    ],
  },
]

export const EVENT_KEYS = EVENTS.map((event) => event.id)
