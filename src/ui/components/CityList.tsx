/** 本宗城池列表：搜索 / 排序 / 定高滚动，右栏「势力」页复用 */
import { cityEconomy } from '../../core/selectors'
import type { City, GameState } from '../../core/types'
import { fmtPct, fmtSigned } from '../../core/format'
import { FilterList } from './FilterList'
import { compareZh, type ListSort } from './listFilter'

interface CityRow {
  id: string
  city: City
  level: number
  netStone: number
  popShare: number
  specialty: string
}

function byName(a: CityRow, b: CityRow): number {
  return compareZh(a.city.name, b.city.name)
}

const SORTS: readonly ListSort<CityRow>[] = [
  {
    key: 'level',
    label: '等级',
    compare: (a, b) => b.level - a.level || b.netStone - a.netStone || byName(a, b),
  },
  {
    key: 'stone',
    label: '产出',
    compare: (a, b) => b.netStone - a.netStone || b.level - a.level || byName(a, b),
  },
  {
    key: 'pop',
    label: '人口',
    compare: (a, b) => b.popShare - a.popShare || b.level - a.level || byName(a, b),
  },
  { key: 'name', label: '名称', compare: byName },
]

export function OwnCityList(props: {
  game: GameState
  cities: City[]
  onSelect: (cityId: string) => void
  maxHeight?: number
}) {
  const rows: CityRow[] = props.cities.map((city) => {
    const economy = cityEconomy(props.game, city)
    return {
      id: city.id,
      city,
      level: city.level,
      netStone: economy.netStone,
      popShare: economy.popCap > 0 ? city.population / economy.popCap : 0,
      specialty: city.specialty,
    }
  })

  return (
    <FilterList
      rows={rows}
      rowId={(row) => row.id}
      rowText={(row) =>
        [row.city.name, row.level + ' 级', row.specialty, fmtSigned(row.netStone) + ' 灵石/年'].join(' ')
      }
      sorts={SORTS}
      defaultSort="level"
      unit="座"
      searchPlaceholder="搜索城池 / 特产"
      empty="暂无本宗城池"
      noMatch="没有匹配的城池"
      maxHeight={props.maxHeight ?? 170}
      renderRow={(row) => (
        <button
          type="button"
          className="unitline clickable"
          title={row.city.name + ' · ' + row.specialty + ' · 人口 ' + fmtPct(row.popShare)}
          onClick={() => props.onSelect(row.city.id)}
        >
          <span className="ava">{row.city.name.slice(0, 1)}</span>
          <span className="nm">{row.city.name}</span>
          <span className="rg">
            {row.level} 级 · {fmtSigned(row.netStone)}/年
          </span>
          <span className="pw">{fmtPct(row.popShare)}</span>
        </button>
      )}
    />
  )
}

