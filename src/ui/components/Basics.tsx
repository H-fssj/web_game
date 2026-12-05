/** 基础展示控件。全部无状态，样式由 styles/widgets.css 提供。 */
import type { ReactNode } from 'react'

export function Section(props: {
  title: ReactNode
  note?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <div className={'sec ' + (props.className ?? '')}>
      <div className="sec-title">
        {props.title}
        {props.note !== undefined ? <small>{props.note}</small> : null}
      </div>
      {props.children}
    </div>
  )
}

export function KV(props: { k: ReactNode; v: ReactNode; tone?: 'up' | 'down' | 'gold'; title?: string }) {
  return (
    <div className="kv" title={props.title}>
      <span className="k">{props.k}</span>
      <span className={'v ' + (props.tone ?? '')}>{props.v}</span>
    </div>
  )
}

export function Bar(props: { value: number; tone?: 'gold' | 'red' | ''; thin?: boolean }) {
  const percent = Math.max(0, Math.min(1, Number.isFinite(props.value) ? props.value : 0)) * 100
  return (
    <div className={'bar ' + (props.tone ?? '') + (props.thin ? ' thin' : '')}>
      <i style={{ width: percent.toFixed(1) + '%' }} />
    </div>
  )
}

export function Tag(props: { children: ReactNode; tone?: 'gold' | 'red' | 'dim'; title?: string }) {
  return (
    <span className={'tag ' + (props.tone ?? '')} title={props.title}>
      {props.children}
    </span>
  )
}

export function StatCell(props: { k: string; v: ReactNode; d?: ReactNode; tone?: 'gold' | 'up' }) {
  return (
    <div className="cell">
      <div className="k">{props.k}</div>
      <div className={'v ' + (props.tone ?? '')}>{props.v}</div>
      {props.d !== undefined ? <div className="d">{props.d}</div> : null}
    </div>
  )
}

export function UnitLine(props: {
  name: string
  realm: string
  power?: ReactNode
  badge?: string
  onClick?: () => void
}) {
  const badge = props.badge ?? props.name.slice(0, 1)
  const content = (
    <>
      <span className="ava">{badge}</span>
      <span className="nm">{props.name}</span>
      <span className="rg">{props.realm}</span>
      {props.power !== undefined ? <span className="pw">{props.power}</span> : null}
    </>
  )
  if (!props.onClick) return <div className="unitline">{content}</div>
  return (
    <button type="button" className="unitline clickable" onClick={props.onClick}>
      {content}
    </button>
  )
}

export function ListRow(props: {
  title: ReactNode
  sub?: ReactNode
  side?: ReactNode
  dot?: 'g' | 'r' | ''
  onClick?: () => void
}) {
  const content = (
    <>
      <span className={'dot ' + (props.dot ?? '')} />
      <span className="txt">
        {props.title}
        {props.sub !== undefined ? <span className="sub">{props.sub}</span> : null}
      </span>
      {props.side !== undefined ? <span className="side">{props.side}</span> : null}
    </>
  )
  if (!props.onClick) return <div className="listitem">{content}</div>
  return (
    <button type="button" className="listitem clickable" onClick={props.onClick}>
      {content}
    </button>
  )
}

export function Empty(props: { children: ReactNode }) {
  return <div className="empty">{props.children}</div>
}
