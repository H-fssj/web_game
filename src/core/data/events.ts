/**
 * 随机事件表。加事件 = 加一条数据 + 组合已有 effect 类型，不需要改结算代码。
 * 文本只描述情境，具体数值由 effects 结算，日志会附上结果。
 *
 * v0.3：材料事件细化到「阶 + 类」；新增声望、妖潮、遗物、商队等事件。
 */
import type { LogKind, MaterialKind } from '../types'

export type EventEffect =
  | { kind: 'resource'; resource: 'stone' | 'food'; min: number; max: number }
  | { kind: 'materials'; tier: number; materialKind?: MaterialKind; min: number; max: number }
  | { kind: 'population'; scope: 'random' | 'all'; pct: number }
  | { kind: 'loyalty'; scope: 'random' | 'all'; amount: number }
  | { kind: 'culture'; amount: number }
  | { kind: 'reputation'; amount: number }
  | { kind: 'militia'; scope: 'random' | 'all'; pct: number }
  | { kind: 'offer' }
  /** 随机赠予一件不高于该阶的成品（丹药或装备） */
  | { kind: 'item'; maxTier: number }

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
      { kind: 'resource', resource: 'stone', min: 900, max: 1800 },
      { kind: 'materials', tier: 1, materialKind: 'herb', min: 1, max: 3 },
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
    effects: [{ kind: 'resource', resource: 'food', min: -2600, max: -1200 }],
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
    id: 'beast_tide',
    title: '妖潮',
    kind: 'bad',
    weight: 4,
    minTurn: 15,
    maxTimes: 3,
    text: '南疆兽潮北上，边城烽火连天。这一波比往年都大。',
    effects: [
      { kind: 'population', scope: 'all', pct: -0.04 },
      { kind: 'militia', scope: 'all', pct: -0.2 },
      { kind: 'loyalty', scope: 'all', amount: -3 },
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
    text: '北境秘境崩解，余地散落四方，门下弟子拾得若干古物。',
    effects: [{ kind: 'materials', tier: 2, materialKind: 'relic', min: 1, max: 2 }],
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
      { kind: 'resource', resource: 'food', min: 1000, max: 2000 },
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
      { kind: 'resource', resource: 'stone', min: 600, max: 1200 },
      { kind: 'resource', resource: 'food', min: 700, max: 1400 },
      { kind: 'materials', tier: 2, materialKind: 'ore', min: 1, max: 2 },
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
      { kind: 'reputation', amount: 8 },
    ],
  },
  {
    id: 'material_lode',
    title: '灵材现世',
    kind: 'good',
    weight: 7,
    minTurn: 8,
    maxTimes: 5,
    text: '山民在后山挖出一窝伴生灵材，成色极好，连夜送进了宗门库房。',
    effects: [{ kind: 'materials', tier: 2, materialKind: 'herb', min: 2, max: 4 }],
  },
  {
    id: 'deep_lode',
    title: '玄材出土',
    kind: 'good',
    weight: 4,
    minTurn: 20,
    maxTimes: 3,
    text: '地脉震动，一座古矿坑口裂开，坑壁嵌着成片的玄材。',
    effects: [
      { kind: 'materials', tier: 3, materialKind: 'ore', min: 1, max: 3 },
      { kind: 'resource', resource: 'stone', min: 500, max: 1100 },
    ],
  },
  {
    id: 'herb_bloom',
    title: '百草同芳',
    kind: 'good',
    weight: 5,
    minTurn: 10,
    maxTimes: 4,
    text: '药田一夜之间开满灵花，连最挑剔的丹师都挑不出毛病。',
    effects: [{ kind: 'materials', tier: 3, materialKind: 'herb', min: 2, max: 3 }],
  },
  {
    id: 'jade_mine',
    title: '玉脉现世',
    kind: 'good',
    weight: 4,
    minTurn: 14,
    maxTimes: 3,
    text: '山体滑坡露出一条玉脉，玉色温润，隐有灵光流转。',
    effects: [
      { kind: 'materials', tier: 3, materialKind: 'jade', min: 1, max: 3 },
      { kind: 'resource', resource: 'stone', min: 300, max: 800 },
    ],
  },
  {
    id: 'relic_awakening',
    title: '古物苏醒',
    kind: 'good',
    weight: 3,
    minTurn: 24,
    maxTimes: 3,
    text: '库房里一件蒙尘古物忽然发出微光，道韵如水波荡开，弟子们若有所悟。',
    effects: [
      { kind: 'materials', tier: 3, materialKind: 'relic', min: 1, max: 2 },
      { kind: 'culture', amount: 300 },
    ],
  },
  {
    id: 'refugee_wave',
    title: '流民南渡',
    kind: 'info',
    weight: 6,
    minTurn: 6,
    maxTimes: 4,
    text: '战乱四起，大批流民涌入城中。人口骤增，粮仓却见了底。',
    effects: [
      { kind: 'population', scope: 'random', pct: 0.08 },
      { kind: 'resource', resource: 'food', min: -1400, max: -600 },
      { kind: 'loyalty', scope: 'random', amount: 2 },
    ],
  },
  {
    id: 'smugglers',
    title: '黑市走私',
    kind: 'info',
    weight: 5,
    minTurn: 9,
    maxTimes: 3,
    text: '一队来路不明的商人深夜叩门，箱子里是玄材，价钱也黑得离谱。',
    effects: [
      { kind: 'resource', resource: 'stone', min: -2600, max: -1200 },
      { kind: 'materials', tier: 3, materialKind: 'jade', min: 1, max: 2 },
    ],
  },
  {
    id: 'artisan_visit',
    title: '丹师来访',
    kind: 'good',
    weight: 5,
    minTurn: 6,
    maxTimes: 3,
    text: '一位游方丹师借宿山门，临行留了两枚自炼的丹药作谢礼。',
    effects: [{ kind: 'item', maxTier: 2 }],
  },
  {
    id: 'auction',
    title: '坊市拍卖',
    kind: 'info',
    weight: 5,
    minTurn: 10,
    maxTimes: 3,
    text: '东域坊市开拍一批稀料，管事咬牙买下，回来时脸色不太好看。',
    effects: [
      { kind: 'resource', resource: 'stone', min: -3000, max: -1200 },
      { kind: 'materials', tier: 3, materialKind: 'relic', min: 1, max: 2 },
    ],
  },
  {
    id: 'ancient_blessing',
    title: '仙缘',
    kind: 'good',
    weight: 2,
    minTurn: 30,
    maxTimes: 2,
    text: '云海深处传来一声钟鸣，一道天材随钟声落入山门，凡俗不敢直视。',
    effects: [
      { kind: 'materials', tier: 4, materialKind: 'relic', min: 1, max: 1 },
      { kind: 'reputation', amount: 12 },
    ],
  },
  {
    id: 'heavenly_omen',
    title: '天现异象',
    kind: 'good',
    weight: 2,
    minTurn: 40,
    maxTimes: 2,
    text: '九星连珠，东域灵气暴涨。各宗都说，这是要出大事的征兆。',
    effects: [
      { kind: 'culture', amount: 600 },
      { kind: 'reputation', amount: 15 },
      { kind: 'materials', tier: 4, materialKind: 'jade', min: 1, max: 2 },
    ],
  },
]

export const EVENT_KEYS = EVENTS.map((event) => event.id)
