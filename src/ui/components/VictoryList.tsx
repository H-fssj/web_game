/** 胜利进度：六条胜利线压成可搜索 / 可排序 / 可展开说明的紧凑列表 */
import { useState } from 'react'
import type { VictoryProgress } from '../../core/selectors'
import { fmtInt } from '../../core/format'
import { FilterList } from './FilterList'
import { compareZh, type ListSort } from './listFilter'

export interface VictoryRow {
  id: string
  name: string
  value: string
  status: string
  statusTone: 'gold' | 'red' | ''
  progress: number
  tone: 'gold' | 'red' | ''
  note: string
  done: boolean
}

function ratio(current: number, total: number): number {
  if (!(total > 0)) return 0
  return Math.max(0, Math.min(1, current / total))
}

/** 把胜利进度转成列表行；纯函数，便于单测 */
export function victoryRows(v: VictoryProgress): VictoryRow[] {
  const hegemonyRatio = ratio(v.hegemony.current, v.hegemony.total)
  const hegemonyDone =
    v.hegemony.enabled &&
    v.hegemony.leader &&
    v.hegemony.current >= v.hegemony.total &&
    v.hegemony.playerShare >= 0.5
  const hegemonyStatus = !v.hegemony.enabled
    ? '已关闭'
    : hegemonyDone
      ? '已达成'
      : v.hegemony.leader
        ? '进行中'
        : '未当选'
  const hegemonyNote = !v.hegemony.enabled
    ? '「铁血征服」已关闭联盟胜利线'
    : v.hegemony.leader
      ? '你为盟主：联盟控制八域且你占其中一半以上即胜利'
      : '需先当选盟主，联盟控制八域'

  const conquestRatio = ratio(v.conquest.current, v.conquest.total)
  const conquestDone = v.conquest.total > 0 && v.conquest.current >= v.conquest.total

  const immortalRatio = ratio(v.ritual.immortalSeals, v.ritual.immortalGoal)
  const immortalDone = v.ritual.immortalGoal > 0 && v.ritual.immortalSeals >= v.ritual.immortalGoal

  const bloodRatio = ratio(v.ritual.blood, v.ritual.bloodGoal)
  const bloodDone = v.ritual.bloodGoal > 0 && v.ritual.blood >= v.ritual.bloodGoal

  const ascensionRatio = v.ascension.complete
    ? 1
    : v.ascension.active
      ? Math.min(1, Math.max(0.1, 1 - v.ascension.remainingTurns / 3))
      : 0

  return [
    {
      id: 'hegemony',
      name: '盟主共主',
      value: v.hegemony.current + ' / ' + v.hegemony.total,
      status: hegemonyStatus,
      statusTone: hegemonyDone ? 'gold' : '',
      progress: hegemonyRatio,
      tone: 'gold',
      note: hegemonyNote,
      done: hegemonyDone,
    },
    {
      id: 'conquest',
      name: '统一征服',
      value: v.conquest.current + ' / ' + v.conquest.total,
      status: conquestDone ? '已达成' : '进行中',
      statusTone: conquestDone ? 'gold' : '',
      progress: conquestRatio,
      tone: '',
      note: '攻占全部 ' + v.conquest.total + ' 座城池即统一八域。',
      done: conquestDone,
    },
    {
      id: 'immortal',
      name: '九仙仙缘',
      value: v.ritual.immortalSeals + ' / ' + v.ritual.immortalGoal,
      status: immortalDone ? '已达成' : '进行中',
      statusTone: immortalDone ? 'gold' : '',
      progress: immortalRatio,
      tone: 'gold',
      note: '首次通关不同秘境各得 1 道仙缘；集齐 ' + v.ritual.immortalGoal + ' 道即九仙降世。',
      done: immortalDone,
    },
    {
      id: 'blood',
      name: '邪祭血值',
      value: fmtInt(v.ritual.blood) + ' / ' + fmtInt(v.ritual.bloodGoal),
      status: bloodDone ? '已达成' : '进行中',
      statusTone: bloodDone ? 'gold' : '',
      progress: bloodRatio,
      tone: 'red',
      note: '需血祭坛；每回合限一次、同城冷却 4 回合，人口与反噬随血值加重。',
      done: bloodDone,
    },
    {
      id: 'ascension',
      name: '白日飞升',
      value: v.ascension.active
        ? v.ascension.charName + ' · ' + (v.ascension.complete ? '破关' : '剩 ' + v.ascension.remainingTurns + ' 回合')
        : '—',
      status: v.ascension.complete ? '已达成' : v.ascension.active ? '进行中' : '未开启',
      statusTone: v.ascension.complete ? 'gold' : '',
      progress: ascensionRatio,
      tone: 'gold',
      note: '渡劫圆满弟子可闭关飞升；3 回合后破关即胜，途中可能遭天劫。',
      done: v.ascension.complete,
    },
    {
      id: 'mandate',
      name: '万民归心',
      value: Math.round(v.mandate.share * 100) + '% · 忠 ' + Math.round(v.mandate.averageLoyalty),
      status: v.mandate.eligible ? '已达成' : '进行中',
      statusTone: v.mandate.eligible ? 'gold' : '',
      progress: ratio(v.mandate.share, 1),
      tone: 'gold',
      note:
        '占半数以上城池、平均忠诚 ≥' +
        v.mandate.goalAverage +
        '、单城 ≥' +
        v.mandate.goalMin +
        '、声望 ≥' +
        v.mandate.goalReputation +
        ' 即德化天下。',
      done: v.mandate.eligible,
    },
  ]
}

const SORTS: readonly ListSort<VictoryRow>[] = [
  {
    key: 'progress',
    label: '进度',
    compare: (a, b) =>
      Number(b.done) - Number(a.done) ||
      b.progress - a.progress ||
      compareZh(a.name, b.name),
  },
  { key: 'name', label: '名称', compare: (a, b) => compareZh(a.name, b.name) },
]

export function VictoryList(props: { victory: VictoryProgress; maxHeight?: number }) {
  const [openId, setOpenId] = useState<string | null>(null)
  const rows = victoryRows(props.victory)

  return (
    <FilterList
      rows={rows}
      rowId={(row) => row.id}
      rowText={(row) => [row.name, row.value, row.status, row.note].join(' ')}
      sorts={SORTS}
      defaultSort="progress"
      unit="线"
      searchPlaceholder="搜索胜利条件"
      empty="暂无胜利条件"
      noMatch="没有匹配的胜利条件"
      maxHeight={props.maxHeight ?? 250}
      renderRow={(row) => {
        const open = openId === row.id
        return (
          <button
            type="button"
            className={'victory-row' + (row.tone ? ' ' + row.tone : '') + (row.done ? ' done' : '')}
            aria-expanded={open}
            title={row.note}
            onClick={() => setOpenId(open ? null : row.id)}
          >
            <span className="head">
              <span className="name">{row.name}</span>
              <span className={'value ' + row.tone}>{row.value}</span>
              <span className={'vstate ' + row.statusTone}>{row.status}</span>
            </span>
            <span className="victory-bar">
              <i style={{ width: (row.progress * 100).toFixed(1) + '%' }} />
            </span>
            {open ? <span className="victory-note">{row.note}</span> : null}
          </button>
        )
      }}
    />
  )
}

