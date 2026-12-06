/**
 * 全局状态桥。
 *
 * 刻意做薄：UI 只拿 game + ui，所有修改都走 dispatch(Command)。
 * core 保持纯函数，store 只负责「替换状态、存档、提示」。
 */
import { create } from 'zustand'
import type { CharId, CityId, Command, CommandResult, GameMode, GameState, ItemKind } from '../core/types'
import { applyCommand } from '../core/commands'
import { createInitialState } from '../core/state'
import { DEFAULT_MODE, normalizeMode } from '../core/data/modes'
import { hashSeed } from '../core/rng'
import { loadFromStorage, saveToStorage } from '../lib/storage'

export type RightTab = 'city' | 'char' | 'faction' | 'diplomacy' | 'event'

export type ModalState =
  | { kind: 'city'; cityId: CityId }
  | { kind: 'character'; charId: CharId }
  | { kind: 'breakthrough'; charId: CharId }
  | { kind: 'attack'; fromCityId: CityId; toCityId?: CityId }
  | { kind: 'reinforce'; fromCityId: CityId }
  | { kind: 'covert'; cityId?: CityId; targetCityId?: CityId }
  | { kind: 'craft'; cityId: CityId; initialKind?: ItemKind }
  | { kind: 'dungeon'; cityId?: CityId; dungeonId?: string }
  | { kind: 'warehouse' }
  | { kind: 'sect' }
  | { kind: 'legion'; legionId?: string }
  | { kind: 'ascension'; charId: string }
  | { kind: 'menu' }
  | { kind: 'help' }
  | null

export interface UiState {
  selectedCityId: CityId | null
  selectedCharId: CharId | null
  tab: RightTab
  modal: ModalState
  toast: { id: number; text: string; kind: 'info' | 'error' } | null
  /** 首次进入 / 菜单点「新开一局」时显示开局模式选择 */
  startScreen: boolean
}

export interface GameStore {
  game: GameState
  ui: UiState
  dispatch: (command: Command) => boolean
  /** 同 dispatch，但把消息也返回给调用方（秘境、炼制结果等） */
  dispatchWithResult: (command: Command) => CommandResult
  selectCity: (id: CityId | null) => void
  selectCharacter: (id: CharId | null) => void
  setTab: (tab: RightTab) => void
  openModal: (modal: ModalState) => void
  closeModal: () => void
  notify: (text: string, kind?: 'info' | 'error') => void
  newGame: (seed?: number, mode?: GameMode) => void
  openStartScreen: () => void
  closeStartScreen: () => void
  replaceGame: (state: GameState) => void
}

function freshGame(seed?: number, mode?: GameMode): GameState {
  return createInitialState(seed ?? hashSeed(String(Date.now()) + Math.random()), mode ?? DEFAULT_MODE)
}

interface BootResult {
  game: GameState
  hasSave: boolean
}

function bootGame(): BootResult {
  const stored = loadFromStorage()
  if (stored) return { game: stored.state, hasSave: true }
  // 首次进入也落一次盘：刷新页面不会换一局
  const game = freshGame()
  saveToStorage(game)
  return { game, hasSave: false }
}

/** 默认选中玩家山门，右栏一进来就是有内容的城池卡 */
function initialUi(game: GameState, startScreen: boolean): UiState {
  const capital = Object.values(game.cities).find((city) => city.owner === game.playerId && city.isCapital)
  return {
    selectedCityId: capital ? capital.id : null,
    selectedCharId: null,
    tab: 'city',
    modal: null,
    toast: null,
    startScreen,
  }
}

let toastSeq = 0
let toastTimer: ReturnType<typeof setTimeout> | null = null

const boot = bootGame()

export const useGameStore = create<GameStore>((set, get) => ({
  game: boot.game,
  ui: initialUi(boot.game, !boot.hasSave),

  dispatch: (command) => get().dispatchWithResult(command).ok,

  dispatchWithResult: (command) => {
    const current = get().game
    const result = applyCommand(current, command)
    if (!result.ok) {
      get().notify(result.error ?? '操作失败', 'error')
      return result
    }
    set({ game: result.state })
    saveToStorage(result.state)
    if (command.kind === 'endTurn' && result.state.status !== 'playing') {
      set((state) => ({ ui: { ...state.ui, modal: null } }))
    }
    // 回合结算的日志已经进纪事，不再用 Toast 刷屏；主动操作则给一句结果
    if (command.kind !== 'endTurn' && result.messages.length > 0) {
      const text = result.messages.slice(0, 4).join('；')
      get().notify(text.length > 160 ? text.slice(0, 157) + '…' : text, 'info')
    }
    return result
  },

  selectCity: (id) =>
    set((state) => ({
      ui: {
        ...state.ui,
        selectedCityId: id,
        selectedCharId: id ? null : state.ui.selectedCharId,
        tab: 'city',
      },
    })),

  selectCharacter: (id) =>
    set((state) => ({ ui: { ...state.ui, selectedCharId: id, tab: 'char' } })),

  setTab: (tab) => set((state) => ({ ui: { ...state.ui, tab } })),

  openModal: (modal) => set((state) => ({ ui: { ...state.ui, modal } })),

  closeModal: () => set((state) => ({ ui: { ...state.ui, modal: null } })),

  notify: (text, kind = 'info') => {
    const id = ++toastSeq
    set((state) => ({ ui: { ...state.ui, toast: { id, text, kind } } }))
    if (toastTimer) clearTimeout(toastTimer)
    toastTimer = setTimeout(() => {
      const current = get().ui.toast
      if (current && current.id === id) set((state) => ({ ui: { ...state.ui, toast: null } }))
    }, 2600)
  },

  newGame: (seed, mode) => {
    const game = freshGame(seed, mode ? normalizeMode(mode) : DEFAULT_MODE)
    saveToStorage(game)
    set({ game, ui: initialUi(game, false) })
  },

  openStartScreen: () => set((state) => ({ ui: { ...state.ui, startScreen: true, modal: null } })),

  closeStartScreen: () => set((state) => ({ ui: { ...state.ui, startScreen: false } })),

  replaceGame: (state) => {
    saveToStorage(state)
    set({ game: state, ui: initialUi(state, false) })
  },
}))

/** 便捷选择器：玩家势力 */
export function usePlayer() {
  return useGameStore((state) => state.game.factions[state.game.playerId])
}
