/** 弟子名册：通用定高列表在驻军场景下的薄封装 */
import type { ReactNode } from 'react'
import { charPower } from '../../core/selectors'
import { realmLabel } from '../../core/data/realms'
import { fmtInt } from '../../core/format'
import type { Character, GameState } from '../../core/types'
import { UnitLine } from './Basics'
import { FilterList } from './FilterList'
import { ROSTER_SORTS, type RosterRow } from './rosterSort'

/** 把城中修士转成名册行，保证左右两处列表口径一致 */
export function rosterRowsOf(game: GameState, characters: Character[]): RosterRow[] {
  return characters.map((character) => ({
    id: character.id,
    name: character.name,
    realm: realmLabel(character.realm, character.stage),
    power: charPower(game, character),
    rank: character.realm * 3 + character.stage,
  }))
}

export function CharacterRoster(props: {
  rows: RosterRow[]
  onPick: (id: string) => void
  empty?: ReactNode
  /** 列表最大高度（px），默认约 5 行 */
  maxHeight?: number
}) {
  return (
    <FilterList
      rows={props.rows}
      rowId={(row) => row.id}
      rowText={(row) => row.name + ' ' + row.realm}
      sorts={ROSTER_SORTS}
      defaultSort="power"
      unit="人"
      searchPlaceholder="搜索姓名 / 境界"
      empty={props.empty ?? '暂无弟子'}
      noMatch="没有匹配的弟子"
      maxHeight={props.maxHeight}
      renderRow={(row) => (
        <UnitLine
          name={row.name}
          realm={row.realm}
          power={fmtInt(row.power)}
          badge={row.name.slice(0, 1)}
          onClick={() => props.onPick(row.id)}
        />
      )}
    />
  )
}
