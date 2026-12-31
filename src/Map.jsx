import React, { useState, useRef, useMemo, useEffect } from 'react'
import { Layers, Maximize, Minimize, Search, Plus, Minus, LocateFixed, ChevronDown, X } from 'lucide-react'
import shapes from './wards.json'
import { statusNames } from './model.mjs'

// Local, decorative basemap. It has no relationship to the simulated routes.
function Basemap() {
  const streets = useMemo(() => {
    let seed = 703
    const rnd = () => {
      seed = (seed * 16807) % 2147483647
      return seed / 2147483647
    }
    const list = []
    for (let j = -2; j < 8; j++)
      for (let i = -2; i < 11; i++) {
        let x = i * 159 + rnd() * 75,
          y = j * 152 + rnd() * 72
        list.push(
          <g key={i + ',' + j} transform={'translate(' + x + ' ' + y + ') rotate(' + (rnd() * 98 - 49) + ')'}>
            {Array.from({ length: 7 }, (_, k) => (
              <path
                key={k}
                d={
                  'M' +
                  rnd() * 31 +
                  ' ' +
                  k * 21 +
                  'h' +
                  (118 + rnd() * 59) +
                  'M' +
                  k * 28 +
                  ' 0v' +
                  (70 + rnd() * 90)
                }
                fill="none"
                stroke="var(--street)"
                strokeWidth={rnd() * 2.4 + 1.5}
              />
            ))}
            {rnd() > 0.35 && (
              <path d="M-32 8l38 -27 54 6 10 14 -5 25 -25 12 -41 -4z" fill="var(--park)" opacity=".75" />
            )}
          </g>,
        )
      }
    return list
  }, [])
  const roads = [
    'M-10 643L120 608 154 543 279 481 440 469 566 330 650 200 654 129 730 -10',
    'M-10 86L169 172 237 172 362 278 397 291 554 303 722 427 970 565 1218 612 1290 672 1440 696 1640 838',
    'M18 924L105 805 273 754 345 670 501 660 728 482 974 388 1087 240 1093 156 1146 76 1166 -90',
    'M-12 352L167 285 307 170 516 112 644 38 819 0',
    'M-40 497L77 404 131 259 132 174 75 66 75 -10',
    'M240 919L323 825 329 730 454 532 423 360 494 204 464 108 420 -8',
    'M562 980L713 775 938 668 1168 534 1228 397 1390 350 1519 214 1675 167',
    'M1541 -20L1424 95 1347 123 1304 257 1239 288 1055 310 899 393 803 491 622 561 537 726 521 854 465 942',
    'M919 940L1038 781 1156 768 1283 716 1374 555 1523 467 1778 420',
    'M1240 997L1341 873 1372 787 1441 744 1483 572 1566 515 1540 418 1630 237',
    'M909 10L961 123 1223 211 1398 221 1557 327 1658 330',
    'M108 0L343 118 448 283 678 628 963 745 1044 900',
    'M-10 710L241 634 271 558 449 503 722 481 1022 546 1177 462 1230 285 1224 187 1315 -17',
  ]
  return (
    <svg className="basemap" aria-hidden="true" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
      <g>{streets}</g>
      <path
        d="M-10 232Q80 266 130 316T257 295Q275 287 285 332T423 409L566 470M1176 -41Q1135 74 1200 94T1370 196Q1495 293 1590 199L1700 123M1012 939Q1033 815 1142 811T1322 807Q1377 836 1448 821T1553 878"
        fill="none"
        stroke="var(--water)"
        strokeWidth="12"
      />
      <path
        d="M289 552l65 8 -11 56 -61 30 -53 -14 36 -30z M1319 314l54 -18 50 6 -31 24 -4 17 -47 15z M1035 697l17 51 42 -85 12 -32 -12 14z"
        fill="var(--water)"
      />
      {[13, 9].map((width) => (
        <g
          fill="none"
          strokeLinejoin="round"
          key={width}
          strokeWidth={width}
          stroke={width === 13 ? 'var(--roadline)' : 'var(--road)'}
        >
          {roads.map((d, i) => (
            <path d={d} key={i} />
          ))}
        </g>
      ))}
      <path
        d="M201 1010Q329 640 601 556L889 431Q1164 347 1250 185L1377 -50"
        fill="none"
        stroke="var(--rail)"
        strokeWidth="6"
        strokeDasharray="10 4"
      />
    </svg>
  )
}
const Base = React.memo(Basemap)
const palettes = [
  ['#99dfbb', '#42bc88', '#fa817a'],
  ['#b2e7cc', '#62cd9d', '#0b9363'],
  ['#a1e4c1', '#ffa5a0', '#f16260'],
]
const layers = ['Collection status', 'Daily demand', 'Backlog']
const keys = [statusNames, ['Under 4 t', '4 – 8 t', 'Over 8 t'], ['Clear', 'Up to 2 t', 'Over 2 t']]
const level = (r, m) =>
  m === 0
    ? r.status
    : m === 1
      ? r.demand < 4
        ? 0
        : r.demand <= 8
          ? 1
          : 2
      : r.backlog === 0
        ? 0
        : r.backlog <= 2
          ? 1
          : 2
// Mild focus on the dense town centre at city scale. Detail views use the source projection.
const lens = (p, c, max, k) =>
  ((p < c ? c : max - c) * Math.asinh((p - c) / k)) / Math.asinh((p < c ? c : max - c) / k) + c
const xOf = (x) => lens(x, 496, 965, 169)
const yOf = (y) => lens(y, 438, 869, 162)
const pathOf = (pts, city) =>
  'M' + pts.map(([x, y]) => (city ? [xOf(x).toFixed(1), yOf(y).toFixed(1)] : [x, y])).join('L') + 'Z'
const all = shapes.map((g) => ({ ...g, d: pathOf(g.points, true) }))
export function Shape({ row, mini = false }) {
  const shape = shapes[row.id - 1],
    [x, y, w, h] = shape.box
  const fill = palettes[0][row.status]
  return (
    <svg
      className={mini ? 'silhouette' : 'singleShape'}
      viewBox={[x - 5, y - 5, w + 10, h + 10].join(' ')}
      role="img"
      aria-label={'Ward ' + row.id + ' outline'}
    >
      <path
        d={pathOf(shape.points, false)}
        fill={fill}
        stroke={mini ? 'none' : 'white'}
        vectorEffect="non-scaling-stroke"
        strokeWidth="2"
      />
      {!mini && (
        <text
          x={shape.x}
          y={shape.y}
          textAnchor="middle"
          dominantBaseline="central"
          fontWeight="750"
          fill="#163127"
          fontSize={Math.max(w, h) * 0.086}
        >
          {row.id}
        </text>
      )}
    </svg>
  )
}
export const match = (row, q) =>
  /^\d+$/.test(q.trim())
    ? String(row.id).startsWith(String(Number(q)))
    : ('ward ' + row.id + ' ' + row.name).toLowerCase().includes(q.trim().toLowerCase()) ||
      String(row.id).padStart(2, '0') === q.trim()
export function WardMap({ rows, open }) {
  const [keyFilter, filter] = useState(null)
  const [layer, setLayer] = useState(0),
    [full, setFull] = useState(false),
    [query, setQuery] = useState(''),
    [focused, setFocused] = useState(false)
  const [pos, setPos] = useState({ z: 1, x: 0, y: 0 }),
    [hover, setHover] = useState(null)
  const drag = useRef(null),
    box = useRef()
  const counts = keys[layer].map((k, i) => rows.filter((w) => level(w, layer) === i).length)
  const results = rows
    .filter((w) => match(w, query))
    .sort((a, b) => (Number(query) === b.id) - (Number(query) === a.id))
  function zoom(delta) {
    setPos((p) => {
      const z = Math.max(1, Math.min(4, p.z + delta))
      return { z, x: z === 1 ? 0 : (p.x * z) / p.z, y: z === 1 ? 0 : (p.y * z) / p.z }
    })
    setHover(null)
  }
  useEffect(() => {
    if (!full) return
    document.body.style.overflow = 'hidden'
    const close = (e) => {
      if (e.key === 'Escape') setFull(false)
    }
    document.addEventListener('keydown', close)
    return () => {
      document.body.style.overflow = ''
      document.removeEventListener('keydown', close)
    }
  }, [full])
  function down(e) {
    drag.current = { x: e.clientX, y: e.clientY, start: pos, moved: false }
    if (pos.z > 1) e.target.setPointerCapture(e.pointerId)
  }
  function move(e) {
    const p = drag.current
    if (pos.z > 1 && p && !p.released && e.buttons === 1) {
      let dx = e.clientX - p.x,
        dy = e.clientY - p.y
      if (Math.abs(dx) + Math.abs(dy) > 4) p.moved = true
      const clamp = (a, b) => Math.min(Math.max(a, -b), b)
      setPos({
        z: pos.z,
        x: clamp(p.start.x + dx, (box.current.offsetWidth * (pos.z - 1)) / 2),
        y: clamp(p.start.y + dy, (box.current.offsetHeight * (pos.z - 1)) / 2),
      })
      setHover(null)
    }
  }
  const enter = (e, row) => {
    if (e.pointerType === 'touch' || e.buttons) return
    const b = box.current.getBoundingClientRect()
    setHover({
      row,
      x: Math.min(b.width - 190, Math.max(5, e.clientX - b.left + 12)),
      y: Math.max(6, e.clientY - b.top - 94),
    })
  }
  return (
    <section className={'panel mapPanel' + (full ? ' expanded' : '')}>
      <div className="panelHead">
        <div className="mapTitle">
          <h2>Ward map</h2>
          <small>
            {keyFilter !== null
              ? counts[keyFilter] + ' highlighted · ' + keys[layer][keyFilter]
              : 'Select a ward to see resources'}
          </small>
        </div>
        <div className="actions">
          <label className="control small">
            <Layers size={16} />
            {layers[layer]}
            <ChevronDown size={15} />
            <select
              aria-label="Map layer"
              value={layer}
              onChange={(e) => {
                setLayer(+e.target.value)
                filter(null)
              }}
            >
              {layers.map((n, i) => (
                <option value={i} key={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <button
            className="square outlined"
            aria-label={full ? 'Exit fullscreen' : 'Expand map'}
            onClick={() => setFull(!full)}
          >
            {full ? <Minimize /> : <Maximize />}
          </button>
        </div>
      </div>
      <div className="mapView" ref={box}>
        <div
          className="mapWorld"
          style={{
            transform: 'translate(' + pos.x + 'px,' + pos.y + 'px) scale(' + pos.z + ')',
            touchAction: pos.z > 1 ? 'none' : 'pan-y',
          }}
          onPointerDown={down}
          onPointerMove={move}
          onPointerCancel={() => (drag.current = null)}
          onPointerUp={() => {
            if (drag.current) drag.current.released = true
          }}
          onPointerLeave={() => setHover(null)}
        >
          <Base />
          <svg
            className="city"
            viewBox="-13 -15 991 900"
            preserveAspectRatio="none"
            role="group"
            aria-label="Vizianagaram Secretariat wards"
          >
            {all.map((g) => {
              const w = rows[g.id - 1],
                n = level(w, layer),
                active = hover?.row?.id === g.id,
                dim = query ? !match(w, query) : keyFilter !== null && keyFilter !== n
              const go = () => open(g.id)
              return (
                <g
                  key={g.id}
                  className={'territory' + (active ? ' hot' : '')}
                  tabIndex={0}
                  role="button"
                  aria-label={'Ward ' + g.id + ', ' + w.name + ', ' + statusNames[w.status]}
                  opacity={dim ? 0.17 : 1}
                  onClick={() => {
                    if (!drag.current?.moved) go()
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      go()
                    }
                  }}
                  onPointerMove={(e) => enter(e, w)}
                  onPointerLeave={() => setHover(null)}
                >
                  <path d={g.d} fill={palettes[layer][n]} />
                  <text
                    x={xOf(g.x)}
                    y={yOf(g.y)}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={layer === 1 && n === 2 ? 'white' : '#142e24'}
                  >
                    {g.id}
                  </text>
                </g>
              )
            })}
          </svg>
        </div>
        <div className="mapSearch">
          <div className="searchBox">
            <Search size={17} />
            <input
              aria-label="Find a ward"
              placeholder="Find a ward"
              value={query}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && results.length) open(results[0].id)
                if (e.key === 'Escape') {
                  setQuery('')
                  e.target.blur()
                }
              }}
              onChange={(e) => {
                setQuery(e.target.value)
                filter(null)
              }}
            />
            {query && (
              <button aria-label="Clear search" onClick={() => setQuery('')}>
                <X size={15} />
              </button>
            )}
          </div>
          {focused && (
            <div className="results" onMouseDown={(e) => e.preventDefault()}>
              {results.length ? (
                results.map((w) => (
                  <button key={w.id} onClick={() => open(w.id)}>
                    <b>Ward {w.id}</b>
                    <span>{w.name}</span>
                  </button>
                ))
              ) : (
                <p>No matching ward</p>
              )}
            </div>
          )}
        </div>
        <div className="north" aria-hidden="true">
          N
          <svg width="22" height="24" viewBox="0 0 22 24">
            <path d="M11 1L1 23 11 18Z" fill="#1b3029" />
            <path d="M11 1L21 23 11 18Z" fill="#87968f" />
          </svg>
        </div>
        <div className="mapBtns">
          <div>
            <button onClick={() => zoom(0.5)} disabled={pos.z === 4} aria-label="Zoom in">
              <Plus />
            </button>
            <button onClick={() => zoom(-0.5)} disabled={pos.z === 1} aria-label="Zoom out">
              <Minus />
            </button>
          </div>
          <button
            aria-label="Recenter map"
            onClick={() => {
              filter(null)
              setPos({ z: 1, x: 0, y: 0 })
              setQuery('')
            }}
          >
            <LocateFixed />
          </button>
        </div>
        <div className="legend">
          {keys[layer].map((k, i) => (
            <button
              key={k}
              title={'Highlight ' + k.toLowerCase() + ' wards'}
              aria-pressed={keyFilter === i}
              onClick={() => {
                filter(keyFilter === i ? null : i)
                setQuery('')
              }}
            >
              <i style={{ background: palettes[layer][i] }} />
              {k}
              <b>{counts[i]}</b>
            </button>
          ))}
        </div>
        {hover && (
          <div className="mapTip" style={{ top: hover.y, left: hover.x }}>
            <b>
              Ward {hover.row.id} · {hover.row.name}
            </b>
            <small>
              {hover.row.need} t to collect · {hover.row.capacity} t capacity
            </small>
            <small>
              {hover.row.backlog ? hover.row.backlog + ' t backlog' : statusNames[hover.row.status]}
            </small>
          </div>
        )}
      </div>
    </section>
  )
}
