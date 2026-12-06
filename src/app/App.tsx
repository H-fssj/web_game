/** 应用外壳：布局 + 弹层路由 + 全局快捷键 */
import { useEffect } from 'react'
import { useGameStore } from '../store/gameStore'
import { TopBar } from '../ui/layout/TopBar'
import { LeftPanel } from '../ui/layout/LeftPanel'
import { MapPane } from '../ui/layout/MapPane'
import { RightPanel } from '../ui/layout/RightPanel'
import { BottomBar } from '../ui/layout/BottomBar'
import { CityScreen } from '../ui/screens/CityScreen'
import { CharacterScreen } from '../ui/screens/CharacterScreen'
import { BreakthroughScreen } from '../ui/screens/BreakthroughScreen'
import { AttackScreen } from '../ui/screens/AttackScreen'
import { ReinforceScreen } from '../ui/screens/ReinforceScreen'
import { CovertScreen } from '../ui/screens/CovertScreen'
import { CraftScreen } from '../ui/screens/CraftScreen'
import { DungeonScreen } from '../ui/screens/DungeonScreen'
import { StartScreen } from '../ui/screens/StartScreen'
import { WarehouseScreen } from '../ui/screens/WarehouseScreen'
import { SectScreen } from '../ui/screens/SectScreen'
import { LegionScreen } from '../ui/screens/LegionScreen'
import { AscensionScreen } from '../ui/screens/AscensionScreen'
import { EndingScreen, HelpScreen, MenuScreen } from '../ui/screens/SystemScreens'
import { Toast } from '../ui/components/Controls'

export function App() {
  const game = useGameStore((state) => state.game)
  const ui = useGameStore((state) => state.ui)
  const dispatch = useGameStore((state) => state.dispatch)
  const closeModal = useGameStore((state) => state.closeModal)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName)) return
      if (event.code === 'Space') {
        if (ui.modal || ui.startScreen) return
        event.preventDefault()
        dispatch({ kind: 'endTurn' })
      }
      if (event.key === 'Escape' && ui.modal) closeModal()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [ui.modal, ui.startScreen, dispatch, closeModal])

  return (
    <div className="app">
      <div className="stage" />
      <div className="mist m1" />
      <div className="mist m2" />
      <div className="grain" />

      <TopBar />

      <main className="main">
        <LeftPanel />
        <MapPane />
        <RightPanel />
      </main>

      <BottomBar />

      {ui.modal?.kind === 'city' ? <CityScreen cityId={ui.modal.cityId} /> : null}
      {ui.modal?.kind === 'character' ? <CharacterScreen charId={ui.modal.charId} /> : null}
      {ui.modal?.kind === 'breakthrough' ? <BreakthroughScreen charId={ui.modal.charId} /> : null}
      {ui.modal?.kind === 'attack' ? (
        <AttackScreen fromCityId={ui.modal.fromCityId} initialTargetId={ui.modal.toCityId} />
      ) : null}
      {ui.modal?.kind === 'reinforce' ? <ReinforceScreen fromCityId={ui.modal.fromCityId} /> : null}
      {ui.modal?.kind === 'covert' ? (
        <CovertScreen cityId={ui.modal.cityId} targetCityId={ui.modal.targetCityId} />
      ) : null}
      {ui.modal?.kind === 'craft' ? (
        <CraftScreen cityId={ui.modal.cityId} initialKind={ui.modal.initialKind} />
      ) : null}
      {ui.modal?.kind === 'dungeon' ? (
        <DungeonScreen initialCityId={ui.modal.cityId} initialDungeonId={ui.modal.dungeonId} />
      ) : null}
      {ui.modal?.kind === 'warehouse' ? <WarehouseScreen /> : null}
      {ui.modal?.kind === 'sect' ? <SectScreen /> : null}
      {ui.modal?.kind === 'legion' ? <LegionScreen legionId={ui.modal.legionId} /> : null}
      {ui.modal?.kind === 'ascension' ? <AscensionScreen charId={ui.modal.charId} /> : null}
      {ui.modal?.kind === 'menu' ? <MenuScreen /> : null}
      {ui.modal?.kind === 'help' ? <HelpScreen /> : null}

      {game.status !== 'playing' ? <EndingScreen /> : null}
      {ui.startScreen ? <StartScreen /> : null}
      {ui.toast ? <Toast text={ui.toast.text} kind={ui.toast.kind} /> : null}
    </div>
  )
}
