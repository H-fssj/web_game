/**
 * v0.4 两条仪式胜利线：九仙降世、邪祭天开。
 */
export const NINE_IMMORTALS_GOAL = 9
export const EVIL_SACRIFICE_GOAL = 9000
export const SACRIFICE_POP = 1000
export const SACRIFICE_BLOOD = 1000
export const SACRIFICE_LOYALTY = 4
export const SACRIFICE_MIN_POP = 2000
export const SCOUT_COST = 200
export const SCOUT_RADIUS = 4
export const INTEL_FRESH_TURNS = 12
export const ASSASSINATION_COST = 400
export const COVERT_INJURY_TURNS = 2

export function ritualLabel(kind: 'immortal' | 'evil'): string {
  return kind === 'immortal' ? '九仙降世' : '邪祭天开'
}
