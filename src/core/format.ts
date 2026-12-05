/** 数字格式化 —— 所有界面共用的唯一实现，避免各处四舍五入不一致 */

export function fmtInt(value: number): string {
  const rounded = Math.round(value)
  const sign = rounded < 0 ? '-' : ''
  return sign + Math.abs(rounded).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

/** 大数缩写：12,480 / 32.6万 / 1.20亿 */
export function fmtCompact(value: number): string {
  const abs = Math.abs(value)
  if (abs >= 1e8) return (value / 1e8).toFixed(2) + '亿'
  if (abs >= 1e4) return (value / 1e4).toFixed(1) + '万'
  return fmtInt(value)
}

export function fmtSigned(value: number): string {
  return (value >= 0 ? '+' : '-') + fmtInt(Math.abs(value))
}

export function fmtPct(ratio: number, digits = 0): string {
  return (ratio * 100).toFixed(digits) + '%'
}

export function fmtSignedPct(ratio: number, digits = 0): string {
  return (ratio >= 0 ? '+' : '-') + Math.abs(ratio * 100).toFixed(digits) + '%'
}

export function fmtTurns(n: number): string {
  return n + ' 回合'
}
