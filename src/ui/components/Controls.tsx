/** 交互控件：按钮、标签页、弹层、提示。 */
import { useEffect, type CSSProperties, type ReactNode } from 'react'

export function Btn(props: {
  children: ReactNode
  tone?: 'gold' | 'dim' | ''
  size?: 'sm'
  on?: boolean
  disabled?: boolean
  title?: string
  className?: string
  onClick?: () => void
}) {
  const classes = ['btn', props.tone ?? '', props.size ?? '', props.on ? 'on' : '', props.className ?? '']
  return (
    <button
      type="button"
      className={classes.filter(Boolean).join(' ')}
      disabled={props.disabled}
      title={props.title}
      onClick={props.onClick}
    >
      {props.children}
    </button>
  )
}

export function TabBar<T extends string>(props: {
  tabs: Array<{ key: T; label: string }>
  active: T
  onChange: (key: T) => void
}) {
  return (
    <div className="tabs">
      {props.tabs.map((tab) => (
        <button
          key={tab.key}
          type="button"
          className={'tab' + (props.active === tab.key ? ' on' : '')}
          onClick={() => props.onChange(tab.key)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  )
}

export function Sheet(props: {
  title: ReactNode
  subtitle?: ReactNode
  onClose: () => void
  className?: string
  style?: CSSProperties
  headExtra?: ReactNode
  children: ReactNode
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') props.onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [props.onClose])

  return (
    <div className="modal-layer" role="dialog" aria-modal="true">
      <div className="backdrop" onClick={props.onClose} />
      <div className={'sheet ' + (props.className ?? '')} style={props.style}>
        <div className="sheet-head">
          <span className="tt">{props.title}</span>
          {props.subtitle !== undefined ? <span className="st">{props.subtitle}</span> : null}
          {props.headExtra}
          <button type="button" className="close" onClick={props.onClose} aria-label="关闭">
            ×
          </button>
        </div>
        {props.children}
      </div>
    </div>
  )
}

export function Toast(props: { text: string; kind: 'info' | 'error' }) {
  return <div className={'toast ' + props.kind}>{props.text}</div>
}
