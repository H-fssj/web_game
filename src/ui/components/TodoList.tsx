/** 待决事务：招揽 / 营建 / 军团 / 扩建共用一套搜索、排序与定高滚动 */
import type { BuildOrder, City, GameState, Legion } from '../../core/types'
import { realmLabel } from '../../core/data/realms'
import { legionPathIndex } from '../../core/sim/movement'
import { fmtInt } from '../../core/format'
import { ListRow } from './Basics'
import { FilterList } from './FilterList'
import { compareZh, type ListSort } from './listFilter'

interface TodoRow {
  id: string
  title: string
  sub: string
  dot: 'g' | 'r' | ''
  kind: string
  /** 越小越紧急 */
  urgency: number
  onClick: () => void
}

const SORTS: readonly ListSort<TodoRow>[] = [
  {
    key: 'urgent',
    label: '紧急',
    compare: (a, b) => a.urgency - b.urgency || compareZh(a.title, b.title),
  },
  { key: 'name', label: '名称', compare: (a, b) => compareZh(a.title, b.title) },
]

export function TodoList(props: {
  game: GameState
  buildOrders: Array<{ city: City; order: BuildOrder }>
  legions: Legion[]
  upgrades: City[]
  onOpenCity: (cityId: string) => void
  onOpenLegion: (legionId: string) => void
  maxHeight?: number
  tools?: boolean
}) {
  const rows: TodoRow[] = []

  for (const offer of props.game.offers) {
    const character = props.game.characters[offer.characterId]
    const city = props.game.cities[offer.cityId]
    if (!character || !city) continue
    rows.push({
      id: 'offer:' + offer.id,
      title: city.name + ' · 弟子「' + character.name + '」',
      sub: realmLabel(character.realm, character.stage) + ' · ' + fmtInt(offer.cost) + ' 灵石可招揽',
      dot: 'g',
      kind: '招揽',
      urgency: 0,
      onClick: () => props.onOpenCity(city.id),
    })
  }

  for (const { city, order } of props.buildOrders) {
    rows.push({
      id: 'build:' + city.id + ':' + order.building,
      title: city.name + ' · 营建中',
      sub: '剩余 ' + order.remainingTurns + ' 回合',
      dot: '',
      kind: '营建',
      urgency: 2,
      onClick: () => props.onOpenCity(city.id),
    })
  }

  for (const legion of props.legions) {
    const index = legionPathIndex(legion)
    const stance = legion.stance === 'intercept' ? '主动截击' : '行军'
    rows.push({
      id: 'legion:' + legion.id,
      title: '军团 → ' + (props.game.cities[legion.targetCityId]?.name ?? ''),
      sub:
        stance +
        ' · ' +
        (index + 1) +
        '/' +
        Math.max(1, legion.path.length) +
        ' 格 · 剩 ' +
        Math.max(0, legion.arriveTurn - props.game.turn) +
        ' 回合',
      dot: legion.stance === 'intercept' ? 'r' : '',
      kind: '军团',
      urgency: 1,
      onClick: () => props.onOpenLegion(legion.id),
    })
  }

  for (const city of props.upgrades) {
    rows.push({
      id: 'upgrade:' + city.id,
      title: city.name + ' · 扩建中',
      sub: '剩余 ' + (city.upgrade?.remainingTurns ?? 0) + ' 回合',
      dot: '',
      kind: '扩建',
      urgency: 3,
      onClick: () => props.onOpenCity(city.id),
    })
  }

  return (
    <FilterList
      rows={rows}
      rowId={(row) => row.id}
      rowText={(row) => row.kind + ' ' + row.title + ' ' + row.sub}
      sorts={SORTS}
      defaultSort="urgent"
      unit="项"
      searchPlaceholder="搜索待决事务"
      empty="暂无待决事务"
      noMatch="没有匹配的事务"
      maxHeight={props.maxHeight ?? 190}
      tools={props.tools ?? rows.length > 3}
      renderRow={(row) => (
        <ListRow dot={row.dot} title={row.title} sub={row.sub} side={row.kind} onClick={row.onClick} />
      )}
    />
  )
}

