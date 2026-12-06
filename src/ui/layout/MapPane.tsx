/** 地图面板：标题条 + 地图 + 指北针 + 图例 */
import { useGameStore } from '../../store/gameStore'
import { TERRAINS, TERRAIN_KEYS } from '../../core/data/terrain'
import { MAP_NAME, REGION_NAME, regionAtHex } from '../../core/data/map'
import { fogStats } from '../../core/fog'
import { HexMap } from '../../render/HexMap'

const SEASONS = ['春', '夏', '秋', '冬']

export function MapPane() {
  const game = useGameStore((state) => state.game)
  const ui = useGameStore((state) => state.ui)
  const selectCity = useGameStore((state) => state.selectCity)
  const openModal = useGameStore((state) => state.openModal)
  const selected = ui.selectedCityId ? game.cities[ui.selectedCityId] : null
  const selectedRegion = selected ? regionAtHex(selected.hex).name : null
  const season = SEASONS[(game.turn - 1) % 4]
  const fog = fogStats(game)

  /** 己方城池直接进入城池面板；非己方只选中，右栏给敌情与出征入口 */
  const handleSelectCity = (cityId: string | null) => {
    if (!cityId) {
      selectCity(null)
      return
    }
    selectCity(cityId)
    const city = game.cities[cityId]
    if (city && city.owner === game.playerId) openModal({ kind: 'city', cityId: city.id })
  }

  return (
    <section className="mapwrap">
      <div className="maphead">
        <span className="name">{MAP_NAME}</span>
        <span className="meta">
          {REGION_NAME} · {selected ? selectedRegion + ' · 坐标 ' + selected.hex.c + ',' + selected.hex.r : '未选中'}
        </span>
        <span className="season">
          迷雾已探 {fog.explored}/{fog.total} · {season}风
        </span>
      </div>

      <HexMap
        game={game}
        selectedCityId={ui.selectedCityId}
        onSelectCity={handleSelectCity}
        onSelectDungeon={(dungeonId) =>
          openModal({ kind: 'dungeon', cityId: ui.selectedCityId ?? undefined, dungeonId })
        }
      />

      <div className="compass">
        <span>北</span>
      </div>

      <div className="map-legend">
        <span title="未探明区域被迷雾覆盖；派细作侦察可点亮">
          <i style={{ background: '#030605' }} />
          迷雾
        </span>
        {TERRAIN_KEYS.map((key) => (
          <span key={key} title={TERRAINS[key].desc}>
            <i style={{ background: TERRAINS[key].legend }} />
            {TERRAINS[key].name}
          </span>
        ))}
      </div>
    </section>
  )
}
