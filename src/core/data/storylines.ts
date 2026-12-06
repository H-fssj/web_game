/**
 * 宗门权斗人物线（v0.6）。
 *
 * 每条人物线围绕一名本宗修士展开，分两幕；每一幕玩家二选一。
 * 选择会改变掌门权威、派系影响、资源、忠诚，并可能奖励法宝 / 功法 / 国策。
 * 同一时间只推进一条，完成后进入 completedStorylines，不再重复触发。
 */
import type { ItemQuality, SectCliqueKey, SectPolicyKey, TechniqueId } from '../types'

export interface StorylineEffects {
  characterLoyalty?: number
  authority?: number
  unrest?: number
  stone?: number
  reputation?: number
  clique?: Partial<Record<SectCliqueKey, number>>
  /** 直接发到府库的成品配方 */
  itemRecipe?: string
  itemQuality?: ItemQuality
  /** 让卷入的修士习得功法 */
  technique?: TechniqueId
  /** 免费颁布的国策 */
  policy?: SectPolicyKey
}

export interface StorylineChoice {
  key: string
  label: string
  detail: string
  effects: StorylineEffects
}

export interface StorylineStage {
  title: string
  text: string
  choices: StorylineChoice[]
}

export interface StorylineDef {
  key: string
  name: string
  glyph: string
  /** 关联派系；null 表示不限 */
  clique: SectCliqueKey | null
  minTurn: number
  desc: string
  stages: StorylineStage[]
}

export const STORYLINES: StorylineDef[] = [
  {
    key: 'sword_oath',
    name: '断剑之誓',
    glyph: '剑',
    clique: 'sword',
    minTurn: 10,
    desc: '剑堂首座要为三年前战死的同门立冢，并当众质问掌门：宗门还记不记得死人的名字。',
    stages: [
      {
        title: '第一幕 · 剑冢',
        text: '剑堂首座 {name} 在议事堂前摆下三百柄断剑，请掌门允其立冢，并许剑堂自行祭拜。律堂认为此举是私结死士。',
        choices: [
          {
            key: 'allow',
            label: '允其立冢',
            detail: '剑堂归心，但门规被开了一道口子。',
            effects: { authority: -2, unrest: -4, clique: { sword: 6 }, characterLoyalty: 8 },
          },
          {
            key: 'deny',
            label: '斥其私结',
            detail: '掌门立威，剑堂离心。',
            effects: { authority: 5, unrest: 5, clique: { sword: -5 }, reputation: 2 },
          },
        ],
      },
      {
        title: '第二幕 · 赠剑',
        text: '{name} 独闯北荒剑冢，带回一柄无名断剑。剑堂请掌门为断剑重铸，或命其封剑闭关。',
        choices: [
          {
            key: 'forge',
            label: '重铸名剑',
            detail: '耗灵石 1200，得一件上品武器，剑堂归心。',
            effects: {
              stone: -1200,
              itemRecipe: 'qingfeng_sword',
              itemQuality: 2,
              clique: { sword: 6 },
              characterLoyalty: 8,
            },
          },
          {
            key: 'seal',
            label: '命其封剑',
            detail: '让 {name} 参习清风剑诀，剑心更稳。',
            effects: { technique: 'qingfeng_jue', authority: 2, characterLoyalty: 4 },
          },
        ],
      },
    ],
  },
  {
    key: 'alchemy_fire',
    name: '丹心谁属',
    glyph: '丹',
    clique: 'alchemy',
    minTurn: 16,
    desc: '丹堂一炉九转丹炼到一半炸了炉，丹堂主张开库补料，律堂要求查账。',
    stages: [
      {
        title: '第一幕 · 炸炉',
        text: '丹堂长老 {name} 满手药灰站在丹房前：炉是炸了，但丹方没错。是开库再炼，还是先查这三年的账？',
        choices: [
          {
            key: 'fund',
            label: '开库补料',
            detail: '耗灵石 1500，丹堂感恩，弟子得丹药。',
            effects: { stone: -1500, characterLoyalty: 10, clique: { alchemy: 6 }, unrest: -3 },
          },
          {
            key: 'audit',
            label: '严查丹方',
            detail: '声望 +6，丹堂受挫。',
            effects: { reputation: 6, clique: { alchemy: -6 }, authority: 3 },
          },
        ],
      },
      {
        title: '第二幕 · 丹成',
        text: '新丹终于出炉，{name} 却把丹方压在案上：此法可传，也可只传一人。',
        choices: [
          {
            key: 'teach',
            label: '传静心诀',
            detail: '{name} 习得静心诀，修炼 +10%。',
            effects: { technique: 'jingxin_jue', characterLoyalty: 5, clique: { alchemy: 3 } },
          },
          {
            key: 'treasure',
            label: '炼成玉佩',
            detail: '耗灵石 800，得一件上品聚灵玉佩。',
            effects: { stone: -800, itemRecipe: 'jade_pendant', itemQuality: 2, clique: { alchemy: 4 } },
          },
        ],
      },
    ],
  },
  {
    key: 'law_reform',
    name: '律法之变',
    glyph: '律',
    clique: 'law',
    minTurn: 22,
    desc: '律堂要重立门规，旧部却拿出开宗祖训。规矩与情分，只能选一边。',
    stages: [
      {
        title: '第一幕 · 祖训',
        text: '律堂首座 {name} 当众烧了半卷祖训：祖训若不能约束活人，便只是死人的字。旧部哗然。',
        choices: [
          {
            key: 'reform',
            label: '重立门规',
            detail: '权威 +8，律堂得势，但宗门震荡。',
            effects: { authority: 8, unrest: 7, clique: { law: 8 } },
          },
          {
            key: 'pardon',
            label: '宽赦旧部',
            detail: '人心归附，律堂离心。',
            effects: { characterLoyalty: 10, unrest: -8, clique: { law: -5 } },
          },
        ],
      },
      {
        title: '第二幕 · 新律',
        text: '新律写成，{name} 请掌门用印。是用在田赋上，还是用在道心上？',
        choices: [
          {
            key: 'land',
            label: '颁均田令',
            detail: '免费颁布均田令 12 回合，声望 +5。',
            effects: { policy: 'juntian', reputation: 5, clique: { law: 4 } },
          },
          {
            key: 'heart',
            label: '授破障心法',
            detail: '{name} 习得破障心法，突破 +5%。',
            effects: { technique: 'pozhang_xinfa', authority: 3, characterLoyalty: 5 },
          },
        ],
      },
    ],
  },
  {
    key: 'old_pact',
    name: '掌门旧约',
    glyph: '约',
    clique: null,
    minTurn: 28,
    desc: '一封没有落款的信送到山门：三十年前的一桩旧约，该还了。',
    stages: [
      {
        title: '第一幕 · 旧信',
        text: '信上只有八个字：「旧约尚在，故人来取。」{name} 认出这是掌门年轻时与一位散修的约定。',
        choices: [
          {
            key: 'honor',
            label: '履约赴约',
            detail: '耗灵石 2500，声望 +10，宗门安定。',
            effects: { stone: -2500, reputation: 10, unrest: -5 },
          },
          {
            key: 'break',
            label: '毁约闭关',
            detail: '掌门权威 +6，但声望受损。',
            effects: { authority: 6, reputation: -10, unrest: 4 },
          },
        ],
      },
      {
        title: '第二幕 · 故人',
        text: '故人留下两样东西：一件旧宝，一卷残经。只能取一样。',
        choices: [
          {
            key: 'treasure',
            label: '取回旧宝',
            detail: '得一件上品法宝「流光珠」。',
            effects: { itemRecipe: 'liuguang_zhu', itemQuality: 2, characterLoyalty: 4 },
          },
          {
            key: 'scripture',
            label: '参悟残经',
            detail: '{name} 习得太上忘情录。',
            effects: { technique: 'taishang_wangqing', characterLoyalty: 6 },
          },
        ],
      },
    ],
  },
]

export const STORYLINE_KEYS: string[] = STORYLINES.map((storyline) => storyline.key)

export function storylineOf(key: string | null | undefined): StorylineDef | null {
  if (!key) return null
  return STORYLINES.find((storyline) => storyline.key === key) ?? null
}
