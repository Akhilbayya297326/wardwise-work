import React, { useState, useEffect, useRef } from 'react'
import { ChevronDown, X, Search, ChevronRight, CheckCircle2 } from 'lucide-react'
import { statusNames, round } from './model.mjs'
import { Shape } from './Map'
export const money = (v) => (v == null ? '—' : '₹' + Math.round(v).toLocaleString('en-IN'))
export const tons = (v) => v.toLocaleString('en-IN', { maximumFractionDigits: 1 }) + ' t'
export const dateText = (d) =>
  new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
export const timeText = (t) =>
  new Date(t).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' })
export const shiftLabel = ['Morning', 'Morning + afternoon', 'All three shifts']
export function Select({ label, value, options, onChange, icon, disabled = false }) {
  return (
    <label className="control">
      {icon}
      <span>{options.find((o) => String(o.value) === String(value))?.label || label}</span>
      <ChevronDown size={16} />
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}>
        {options.map((o) => (
          <option value={o.value} disabled={o.disabled} key={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  )
}
export const options = (list) => list.map((label, value) => ({ value, label }))
export const wardOptions = (rows) =>
  rows.map((w) => ({ value: w.id, label: 'Ward ' + w.id + ' · ' + w.name }))
export function Status({ row }) {
  return (
    <span className={'badge s' + row.status}>
      <i />
      {statusNames[row.status]}
    </span>
  )
}
export function Dialog({ title, close, children, wide }) {
  const ref = useRef()
  useEffect(() => {
    const el = ref.current
    el.showModal()
    document.body.style.overflow = 'hidden'
    return () => {
      el.close()
      document.body.style.overflow = ''
    }
  }, [])
  return (
    <dialog
      ref={ref}
      className={wide ? 'wide' : ''}
      onCancel={close}
      aria-label={title}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div>
        <div className="panelHead">
          <h2>{title}</h2>
          <button aria-label="Close" className="square" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Priority({ stats, open, all }) {
  const [tab, setTab] = useState(0)
  const items = tab === 0 ? stats.priority : stats.underused
  return (
    <section className="panel priority">
      <div className="panelHead">
        <h2>{tab === 0 ? 'Priority wards' : 'Wasted resources'}</h2>
        <div className="segmented">
          <button aria-pressed={tab === 0} onClick={() => setTab(0)}>
            Overloaded ({stats.priority.length})
          </button>
          <button aria-pressed={tab === 1} onClick={() => setTab(1)}>
            Wasted ({stats.underused.length})
          </button>
        </div>
      </div>
      <div className="priorityList">
        {items.slice(0, 5).map((w) => (
          <button key={w.id} onClick={() => open(w.id)} className="priorityRow">
            <span className="shapeBox" aria-hidden="true">
              <Shape row={w} mini />
            </span>
            <span className="twoLines">
              <b>Ward {w.id}</b>
              <small>{w.name}</small>
            </span>
            <span className="twoLines amount">
              <b>{tab === 0 ? tons(w.backlog) : tons(w.wasted)}</b>
              <small>{tab === 0 ? 'Backlog' : Math.round(w.util) + '% used · ' + money(w.wasteCost)}</small>
            </span>
            <ChevronRight size={17} />
          </button>
        ))}
        {tab === 0 && !stats.priority.length && (
          <div className="allCovered">
            <CheckCircle2 />
            <h2>All 60 wards covered</h2>
            <p>Every ward has enough capacity to clear its waste.</p>
            <Facts
              items={[
                ['Collection', tons(stats.collected)],
                ['Wasted capacity', tons(stats.wasted)],
              ]}
            />
          </div>
        )}
        {tab === 1 && !stats.underused.length && (
          <div className="allCovered">
            <CheckCircle2 />
            <h2>No under-used wards</h2>
            <p>All assigned trucks are operating at 65% utilization or higher.</p>
            <Facts
              items={[
                ['Fleet utilization', round(stats.util) + '%'],
                ['Idle capacity', tons(stats.wasted)],
              ]}
            />
          </div>
        )}
        {items.length > 0 && items.length < 5 && (
          <div className="empty">
            <CheckCircle2 />
            {tab === 0 ? 'All other wards are covered.' : 'All other wards are well utilized.'}
          </div>
        )}
      </div>
      <div className="priorityBottom">
        <button className="btn light block" onClick={all}>
          View all wards
        </button>
      </div>
    </section>
  )
}
export function Filter({ value, set, placeholder = 'Search ward or area' }) {
  return (
    <div className="searchBox outlined">
      <Search size={17} />
      <input
        aria-label={placeholder}
        value={value}
        onChange={(e) => set(e.target.value)}
        placeholder={placeholder}
      />
      {value && (
        <button onClick={() => set('')} aria-label="Clear search">
          <X size={15} />
        </button>
      )}
    </div>
  )
}
export function Facts({ items }) {
  return (
    <div className="facts">
      {items.map(([label, note]) => (
        <div key={label}>
          <small>{label}</small>
          <strong>{note}</strong>
        </div>
      ))}
    </div>
  )
}
