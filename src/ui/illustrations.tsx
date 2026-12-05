/** 程序化插画：城池场景与修士立绘。正式版可替换为美术素材，接口不变。 */
import { useId } from 'react'
import type { RootKey, TerrainKey } from '../core/types'

interface Palette {
  skyTop: string
  skyBottom: string
  far: string
  mid: string
  near: string
  water: string
  moon: string
  glow: string
}

const PALETTES: Record<string, Palette> = {
  default: {
    skyTop: '#223a30',
    skyBottom: '#0b1511',
    far: '#263b2e',
    mid: '#152219',
    near: '#0a100d',
    water: '#123039',
    moon: '#e8cf95',
    glow: '#9fc6b4',
  },
  snow: {
    skyTop: '#2b3740',
    skyBottom: '#0d161b',
    far: '#33424a',
    mid: '#1d2a31',
    near: '#0b1216',
    water: '#1a3038',
    moon: '#dbe7ee',
    glow: '#b8cdd8',
  },
  peak: {
    skyTop: '#2d3326',
    skyBottom: '#0d120c',
    far: '#3b4130',
    mid: '#232b1d',
    near: '#0c110c',
    water: '#182c2c',
    moon: '#f0dca8',
    glow: '#c9d6b0',
  },
  swamp: {
    skyTop: '#2a2338',
    skyBottom: '#0c0a12',
    far: '#332a45',
    mid: '#1e1830',
    near: '#0b0912',
    water: '#1c1830',
    moon: '#cbb8e0',
    glow: '#9a86b8',
  },
  beastplain: {
    skyTop: '#332a1c',
    skyBottom: '#100d08',
    far: '#3d3120',
    mid: '#241c11',
    near: '#0e0b07',
    water: '#231a10',
    moon: '#e8b878',
    glow: '#c9a06a',
  },
  lake: {
    skyTop: '#1e3540',
    skyBottom: '#091318',
    far: '#24404a',
    mid: '#152a32',
    near: '#081015',
    water: '#123039',
    moon: '#d8e8f0',
    glow: '#8fb8c8',
  },
  forest: {
    skyTop: '#1e3227',
    skyBottom: '#08110c',
    far: '#27402f',
    mid: '#16271c',
    near: '#08110c',
    water: '#12302a',
    moon: '#d8e8d0',
    glow: '#9fc6b4',
  },
}

function paletteFor(terrain: TerrainKey): Palette {
  return PALETTES[terrain] ?? PALETTES.default
}

export function CityArt({ terrain, capital }: { terrain: TerrainKey; capital: boolean }) {
  const uid = useId().replace(/:/g, '')
  const palette = paletteFor(terrain)
  const towerTop = capital ? 92 : 100
  const scale = capital ? 1.1 : 1

  return (
    <svg viewBox="0 0 294 180" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={'sky' + uid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={palette.skyTop} />
          <stop offset="1" stopColor={palette.skyBottom} />
        </linearGradient>
        <linearGradient id={'water' + uid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={palette.water} />
          <stop offset="1" stopColor="#08120f" />
        </linearGradient>
        <filter id={'blur' + uid}>
          <feGaussianBlur stdDeviation="6" />
        </filter>
      </defs>

      <rect width="294" height="180" fill={'url(#sky' + uid + ')'} />
      <circle cx="228" cy="38" r="16" fill={palette.moon} opacity="0.18" />
      <circle cx="228" cy="38" r="16" fill="none" stroke={palette.moon} strokeWidth="0.6" opacity="0.35" />

      <path d="M0 118 L42 88 L76 106 L118 68 L162 110 L206 84 L246 108 L294 90 L294 180 L0 180Z" fill={palette.far} />
      <path d="M0 138 L58 110 L104 132 L152 102 L208 134 L256 116 L294 130 L294 180 L0 180Z" fill={palette.mid} />

      <rect y="150" width="294" height="30" fill={'url(#water' + uid + ')'} />
      <path d="M40 160 H120 M160 166 H250 M90 172 H170" stroke="#2f6f82" strokeWidth="0.8" opacity="0.35" />

      <g transform={'translate(145 150) scale(' + scale + ') translate(-145 -150)'}>
        <rect x="96" y="136" width="112" height="16" fill={palette.near} stroke="rgba(201,169,97,.28)" strokeWidth="0.8" />
        <rect x="118" y="128" width="68" height="10" fill={palette.near} stroke="rgba(201,169,97,.22)" strokeWidth="0.7" />
        <rect x="140" y="140" width="12" height="12" fill="#1b2b22" stroke="rgba(201,169,97,.35)" strokeWidth="0.6" />

        <path d={'M133 118 L157 118 L145 ' + (towerTop + 10) + 'Z'} fill={palette.near} stroke="rgba(201,169,97,.3)" strokeWidth="0.6" />
        <path d={'M136 128 L154 128 L145 ' + (towerTop + 20) + 'Z'} fill={palette.near} stroke="rgba(201,169,97,.28)" strokeWidth="0.6" />
        <path d={'M133 138 L157 138 L145 ' + (towerTop + 30) + 'Z'} fill={palette.near} stroke="rgba(201,169,97,.26)" strokeWidth="0.6" />
        <line x1="145" y1={towerTop} x2="145" y2={towerTop + 10} stroke="rgba(201,169,97,.5)" strokeWidth="1" />
        <circle cx="145" cy={towerTop} r="1.6" fill={palette.moon} opacity="0.8" />
      </g>

      {terrain === 'forest' ? (
        <g opacity="0.9">
          <path d="M28 150 L34 132 L40 150Z M44 152 L52 128 L60 152Z M246 152 L254 130 L262 152Z" fill={palette.near} />
        </g>
      ) : null}

      <ellipse cx="60" cy="150" rx="70" ry="12" fill={palette.glow} opacity="0.1" filter={'url(#blur' + uid + ')'} />
      <ellipse cx="240" cy="146" rx="60" ry="10" fill={palette.glow} opacity="0.08" filter={'url(#blur' + uid + ')'} />
    </svg>
  )
}

const ROOT_TINTS: Record<RootKey, { robe: string; edge: string; glow: string }> = {
  mixed: { robe: '#232d28', edge: 'rgba(150,168,156,.28)', glow: '#8b948c' },
  low: { robe: '#22392d', edge: 'rgba(111,211,168,.24)', glow: '#6fd3a8' },
  mid: { robe: '#22392d', edge: 'rgba(111,211,168,.3)', glow: '#6fd3a8' },
  high: { robe: '#1f3a30', edge: 'rgba(111,211,168,.38)', glow: '#6fd3a8' },
  earth: { robe: '#3a3220', edge: 'rgba(201,169,97,.38)', glow: '#c9a961' },
  heaven: { robe: '#20343a', edge: 'rgba(140,220,220,.4)', glow: '#9fe8e0' },
  void: { robe: '#2c2338', edge: 'rgba(180,150,220,.4)', glow: '#b08fd8' },
}

export function CharacterPortrait({ name, root }: { name: string; root: RootKey }) {
  const uid = useId().replace(/:/g, '')
  const tint = ROOT_TINTS[root]
  const mark = name.slice(0, 1)

  return (
    <svg viewBox="0 0 250 300" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <radialGradient id={'bg' + uid} cx="50%" cy="36%" r="66%">
          <stop offset="0" stopColor="#1c3128" />
          <stop offset="0.55" stopColor="#0f1a15" />
          <stop offset="1" stopColor="#060c09" />
        </radialGradient>
        <linearGradient id={'robe' + uid} x1="0.1" y1="0" x2="0.6" y2="1">
          <stop offset="0" stopColor={tint.robe} />
          <stop offset="0.6" stopColor="#101d17" />
          <stop offset="1" stopColor="#080f0c" />
        </linearGradient>
        <radialGradient id={'glow' + uid} cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor={tint.glow} stopOpacity="0.2" />
          <stop offset="1" stopColor={tint.glow} stopOpacity="0" />
        </radialGradient>
      </defs>

      <rect width="250" height="300" fill={'url(#bg' + uid + ')'} />
      <ellipse cx="125" cy="120" rx="70" ry="96" fill={'url(#glow' + uid + ')'} />
      <text x="125" y="212" textAnchor="middle" fontFamily="STKaiti,KaiTi,serif" fontSize="176" fill={tint.glow} opacity="0.065">
        {mark}
      </text>
      <circle cx="125" cy="120" r="88" fill="none" stroke={tint.edge} strokeWidth="0.8" opacity="0.5" />
      <circle cx="125" cy="120" r="70" fill="none" stroke="rgba(201,169,97,.2)" strokeWidth="0.6" strokeDasharray="2 6" />

      <line x1="38" y1="66" x2="212" y2="288" stroke="rgba(201,169,97,.5)" strokeWidth="1.3" />
      <line x1="38" y1="66" x2="56" y2="84" stroke="rgba(201,169,97,.85)" strokeWidth="4" />

      <path d="M106 70 C 88 98 84 136 90 168 L102 160 C 97 132 101 102 110 82 Z" fill="#070d0a" />
      <path
        d="M125 108 C 113 108 104 113 99 122 C 89 146 80 190 76 248 L174 248 C 170 190 161 146 151 122 C 146 113 137 108 125 108 Z"
        fill={'url(#robe' + uid + ')'}
        stroke={tint.edge}
        strokeWidth="0.9"
      />
      <path d="M99 124 C 82 140 68 174 62 216 L88 224 C 94 188 104 156 112 136 Z" fill="#0b1611" stroke={tint.edge} strokeWidth="0.7" opacity="0.8" />
      <path d="M151 124 C 168 140 182 174 188 216 L162 224 C 156 188 146 156 138 136 Z" fill="#0b1611" stroke={tint.edge} strokeWidth="0.7" opacity="0.8" />

      <rect x="98" y="186" width="54" height="7" fill="rgba(201,169,97,.42)" />
      <rect x="118" y="181" width="14" height="17" fill="rgba(201,169,97,.62)" />
      <path d="M112 108 L125 134 L138 108" fill="none" stroke="rgba(201,169,97,.38)" strokeWidth="1" />

      <ellipse cx="125" cy="89" rx="17" ry="20" fill="#1b2c23" stroke={tint.edge} strokeWidth="0.8" />
      <path d="M108 84 C 107 63 143 63 142 84 C 142 71 135 64 125 64 C 115 64 108 71 108 84 Z" fill="#060b09" />
      <line x1="110" y1="82" x2="140" y2="82" stroke="rgba(201,169,97,.4)" strokeWidth="1.2" />
      <ellipse cx="125" cy="55" rx="11" ry="7" fill="#060b09" stroke="rgba(201,169,97,.35)" strokeWidth="0.6" />
      <line x1="125" y1="48" x2="125" y2="37" stroke="rgba(201,169,97,.65)" strokeWidth="1" />

      <path d="M104 154 C 114 162 136 162 146 154" fill="none" stroke="rgba(201,169,97,.18)" strokeWidth="0.8" />
      <path d="M98 204 C 112 212 138 212 152 204" fill="none" stroke="rgba(201,169,97,.14)" strokeWidth="0.8" />
      <path d="M110 226 L140 226" stroke="rgba(201,169,97,.1)" strokeWidth="0.8" />

      <circle cx="58" cy="52" r="1.3" fill="#d8e8de" opacity="0.3" />
      <circle cx="196" cy="94" r="1.1" fill="#d8e8de" opacity="0.24" />
      <circle cx="70" cy="128" r="1" fill="#d8e8de" opacity="0.2" />
      <circle cx="184" cy="176" r="1.4" fill="#d8e8de" opacity="0.22" />
      <circle cx="52" cy="226" r="1" fill="#d8e8de" opacity="0.16" />
    </svg>
  )
}
