/** 颜色工具：地图上的明暗变化用，避免为每格多画一层半透明多边形 */
export function shade(hex: string, amount: number): string {
  const value = hex.replace('#', '')
  const num = Number.parseInt(value.length === 3 ? value.split('').map((c) => c + c).join('') : value, 16)
  const r = (num >> 16) & 255
  const g = (num >> 8) & 255
  const b = num & 255
  const mix = (channel: number) => {
    const next = amount >= 0 ? channel + (255 - channel) * amount : channel * (1 + amount)
    return Math.max(0, Math.min(255, Math.round(next)))
  }
  return 'rgb(' + mix(r) + ',' + mix(g) + ',' + mix(b) + ')'
}

/** 稳定的伪随机 [-1, 1]，同一格永远得到同一个值 */
export function tileNoise(c: number, r: number): number {
  const raw = Math.sin(c * 12.9898 + r * 78.233) * 43758.5453
  return (raw - Math.floor(raw)) * 2 - 1
}
