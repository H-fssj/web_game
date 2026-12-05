import { describe, expect, it } from 'vitest'
import { newGame } from './helpers'
import { deserializeSave, serializeSave, SAVE_KIND } from '@/core/save'
import { SCHEMA_VERSION } from '@/core/state'

describe('存档', () => {
  it('序列化后能完整读回', () => {
    const state = newGame(555)
    const raw = serializeSave(state)
    const result = deserializeSave(raw)
    expect(result.ok).toBe(true)
    expect(result.state?.turn).toBe(1)
    expect(result.state?.playerId).toBe(state.playerId)
    expect(JSON.stringify(result.state)).toBe(JSON.stringify(state))
  })

  it('拒绝非法 JSON', () => {
    const result = deserializeSave('{not json')
    expect(result.ok).toBe(false)
    expect(result.error).toContain('JSON')
  })

  it('拒绝未来版本的存档', () => {
    const raw = JSON.stringify({ kind: SAVE_KIND, version: SCHEMA_VERSION + 5, state: {} })
    const result = deserializeSave(raw)
    expect(result.ok).toBe(false)
    expect(result.error).toContain('更新的版本')
  })

  it('缺少必要字段时报错', () => {
    const raw = JSON.stringify({ kind: SAVE_KIND, version: 1, state: { turn: 1 } })
    const result = deserializeSave(raw)
    expect(result.ok).toBe(false)
  })

  it('引用丢失的官职会被修复并给出警告', () => {
    const state = newGame(556)
    state.cities.linjiang.officials.mayor = 'ghost'
    const result = deserializeSave(serializeSave(state))
    expect(result.ok).toBe(true)
    expect(result.warnings.length).toBeGreaterThan(0)
    expect(result.state?.cities.linjiang.officials.mayor).toBeNull()
  })

  it('候选指向不存在的角色时会被清掉', () => {
    const state = newGame(557)
    state.offers.push({ id: 'bad', cityId: 'linjiang', characterId: 'nobody', cost: 200 })
    const result = deserializeSave(serializeSave(state))
    expect(result.ok).toBe(true)
    expect(result.state?.offers.some((offer) => offer.id === 'bad')).toBe(false)
  })
})
