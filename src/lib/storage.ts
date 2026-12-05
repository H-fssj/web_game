/** 浏览器侧的小工具：本地存档、文件下载、文件读取 */
import type { GameState } from '../core/types'
import { deserializeSave, serializeSave } from '../core/save'

const STORAGE_KEY = 'jiuxianjie.autosave.v1'

export function saveToStorage(state: GameState): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, serializeSave(state))
    return true
  } catch {
    return false
  }
}

export function loadFromStorage(): { state: GameState; warnings: string[] } | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const result = deserializeSave(raw)
    if (!result.ok || !result.state) return null
    return { state: result.state, warnings: result.warnings }
  } catch {
    return null
  }
}

export function clearStorage(): void {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    /* 忽略隐私模式下的写入失败 */
  }
}

export function downloadText(filename: string, text: string): void {
  const blob = new Blob([text], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

export function pickFile(): Promise<string | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'application/json,.json'
    input.onchange = () => {
      const file = input.files?.[0]
      if (!file) {
        resolve(null)
        return
      }
      const reader = new FileReader()
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null)
      reader.onerror = () => resolve(null)
      reader.readAsText(file)
    }
    input.click()
  })
}
