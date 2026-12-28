import { memo, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react'
import { Icon, type IconName } from '../components/Icon'
import { StatBlock } from '../components/StatBlock'
import { LinkedFrom, TitleInput } from '../components/Links'
import { PanZoom, type PanZoomHandle, type Point } from '../components/PanZoom'
import { Avatar, Cropped, DeleteButton, DmTag, Empty, Field, FileButton, IconButton, Markdown, NumberInput, TextInput, VisibilityToggle } from '../components/ui'
import { useFullscreen } from '../lib/fullscreen'
import { CENTERED } from '../lib/crop'
import { gridFromName, saveImage, useImage } from '../lib/images'
import { monsterInitiative, SIZES } from '../lib/monsters'
import { rollFor } from '../lib/roller'
import { applyDamage, applyHealing, CONDITIONS, initiative, newId } from '../lib/rules'
import { monsterStats, useOfficial } from '../lib/srd'
import { d20 } from '../lib/dice'
import { go } from '../lib/router'
import { editable, get, me, put, putSecret, remove, update, useStore, visible } from '../lib/store'
import type { Battle, Token } from '../lib/types'

const COLORS = ['#a62b16', '#2f57c9', '#1d5b52', '#7a4a9e', '#4a6b3a', '#8a5a14', '#33405f', '#b03a73']
const byInitiative = (a: Token, b: Token) => (b.initiative ?? -99) - (a.initiative ?? -99) || a.name.localeCompare(b.name)
const cellSize = (b: Battle) => b.width / b.cols

export function Battles({ id, onDice }: { id: string; onDice: () => void }) {
  // Kept here so that switching to another battle map stays in full screen.
  const [full, toggleFull] = useFullscreen()
  const { me } = useStore()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const all = visible('battles')
  const active = get('campaign', 'main')?.activeBattle
  const battle = id ? all.find((b) => b.id === id) : all.find((b) => b.id === active) ?? all[0]
  const upload = async (file: File) => {
    setError('')
    setBusy(true)
    try {
      const img = await saveImage(file)
      const bid = newId()
      put('battles', {
        id: bid, by: me.id, updated: 0, visibility: 'dm', name: file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '), ...img,
        cols: gridFromName(file.name, img.width, img.height) ?? Math.max(5, Math.round(img.width / 70)), offsetX: 0, offsetY: 0, showGrid: true, feet: 5, fog: false, revealed: [], round: 1, turn: '',
      })
      go('battle', bid)
    } catch (e) {
      setError(e instanceof Error ? e.message : "That map couldn't be added.")
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="stage">
      <header className="stage-bar">
        <h1>Battle maps</h1>
        {all.length > 0 && (
          <select id="battle-pick" aria-label="Battle map" value={battle?.id ?? ''} onChange={(e) => go('battle', e.target.value)}>
            {!battle && <option value="">Pick a battle map</option>}
            {all.map((b) => <option key={b.id} value={b.id}>{b.name}{b.visibility === 'dm' ? ' (DM only)' : ''}</option>)}
          </select>
        )}
        {me.role === 'dm' && <FileButton label={busy ? 'Adding…' : 'Add battle map'} accept="image/*" onFile={upload} />}
        {error && <p className="error" role="alert">{error}</p>}
      </header>
      {battle ? <BattleView key={battle.id} b={battle} full={full} onFull={toggleFull} onDice={onDice} /> : <Empty title={id ? "This battle map isn't available" : 'No battle maps yet'}><p>{me.role === 'dm' ? 'Add a map picture. A size like 30x20 in the file name sets the grid for you.' : 'Your DM has not opened a battle map yet.'}</p></Empty>}
    </div>
  )
}

type Tool = 'move' | 'measure' | 'reveal' | 'hide'

function BattleView({ b, full, onFull, onDice }: { b: Battle; full: boolean; onFull: () => void; onDice: () => void }) {
  const { me } = useStore()
  const dm = me.role === 'dm'
  const url = useImage(b.image)
  const pz = useRef<PanZoomHandle>(null)
  const [tool, setTool] = useState<Tool>('move')
  const [brush, setBrush] = useState(1)
  const [selected, setSelected] = useState('')
  const [settings, setSettings] = useState(false)
  const [side, setSide] = useState(false)
  const [line, setLine] = useState<{ from: Point; to: Point } | null>(null)
  const [draft, setDraft] = useState<Set<string> | null>(null)
  const painting = useRef<Set<string> | null>(null)
  const tokens = visible('tokens').filter((t) => t.battleId === b.id)
  const cell = cellSize(b)
  const rows = Math.ceil(b.height / cell)
  const revealed = draft ?? new Set(b.revealed)
  const inFog = (t: Token) => b.fog && !Array.from({ length: Math.ceil(t.size) ** 2 }, (_, i) => `${Math.floor(t.col) + (i % Math.ceil(t.size))},${Math.floor(t.row) + Math.floor(i / Math.ceil(t.size))}`).some((k) => revealed.has(k))
  // Players keep sight of their own token even in the dark.
  const shown = tokens.filter((t) => dm || !inFog(t) || editable('tokens', t))
  const token = shown.find((t) => t.id === selected)

  const center = (p: Point): Point => ({ x: (Math.floor((p.x - b.offsetX) / cell) + 0.5) * cell + b.offsetX, y: (Math.floor((p.y - b.offsetY) / cell) + 0.5) * cell + b.offsetY })
  const draw = (phase: 'start' | 'move' | 'end', p: Point) => {
    if (tool === 'measure') {
      const at = center(p)
      if (phase === 'start') setLine({ from: at, to: at })
      else if (phase === 'move') setLine((l) => l && { ...l, to: at })
      return
    }
    if (phase === 'start') painting.current = new Set(b.revealed)
    const set = painting.current
    if (!set) return
    const [c, r] = [Math.floor((p.x - b.offsetX) / cell), Math.floor((p.y - b.offsetY) / cell)]
    const reach = brush - 1
    for (let x = c - reach; x <= c + reach; x++)
      for (let y = r - reach; y <= r + reach; y++) {
        if (tool === 'reveal') set.add(`${x},${y}`)
        else set.delete(`${x},${y}`)
      }
    if (phase === 'end') {
      update('battles', b.id, { revealed: [...set] })
      painting.current = null
      setDraft(null)
    } else setDraft(new Set(set))
  }
  const squares = line ? Math.max(Math.abs(line.to.x - line.from.x), Math.abs(line.to.y - line.from.y)) / cell : 0

  const toolButton = (t: Tool, icon: IconName, label: string) => <IconButton icon={icon} label={label} active={tool === t} onClick={() => { setTool(t); setLine(null) }} />
  return (
    <div className={`stage-body battle ${full && !side ? 'map-only' : ''}`}>
      <div className="canvas">
        <PanZoom ref={pz} width={b.width} height={b.height} label={`${b.name}. Drag to move, scroll to zoom.`} onTap={() => setSelected('')} onDraw={tool === 'move' ? undefined : draw}>
          {url && <img src={url} alt="" draggable={false} style={{ width: b.width, height: b.height }} />}
          {b.showGrid && <Grid b={b} />}
          {b.fog && <Fog b={b} rows={rows} revealed={revealed} dm={dm} />}
          {shown.map((t) => <Piece key={t.id} t={t} b={b} pz={pz} on={t.id === selected} turn={b.turn === t.id} dim={inFog(t)} still={tool !== 'move'} onSelect={() => { setSelected(t.id); setSettings(false) }} />)}
          {line && (
            <svg className="overlay" width={b.width} height={b.height}>
              <line x1={line.from.x} y1={line.from.y} x2={line.to.x} y2={line.to.y} stroke="#fff" strokeWidth={cell * 0.14} strokeLinecap="round" />
              <line x1={line.from.x} y1={line.from.y} x2={line.to.x} y2={line.to.y} stroke="#d43f22" strokeWidth={cell * 0.07} strokeLinecap="round" />
            </svg>
          )}
          {line && <span className="measure" style={{ left: line.to.x, top: line.to.y }}>{Math.round(squares * b.feet)} ft.</span>}
        </PanZoom>
        <div className="tools">
          <button type="button" className="btn small" onClick={onFull}><Icon name={full ? 'shrink' : 'expand'} size={18} /> {full ? 'Exit full screen' : 'Full screen'}</button>
          {full && (
            <div className="tool-group">
              <IconButton icon="list" label="Turn order and details" active={side} onClick={() => setSide(!side)} />
              <IconButton icon="die" label="Dice" onClick={onDice} />
            </div>
          )}
          <div className="tool-group">
            {toolButton('move', 'hand', 'Move map and tokens')}
            {toolButton('measure', 'ruler', 'Measure distance')}
            {dm && b.fog && toolButton('reveal', 'eye', 'Reveal squares')}
            {dm && b.fog && toolButton('hide', 'fog', 'Cover squares')}
          </div>
          {(tool === 'reveal' || tool === 'hide') && (
            <div className="segmented" role="group" aria-label="Brush size">
              {[1, 2, 3].map((n) => <button key={n} type="button" aria-pressed={brush === n} onClick={() => setBrush(n)}>{n * 2 - 1} × {n * 2 - 1}</button>)}
            </div>
          )}
        </div>
      </div>
      <aside className="panel" aria-label="Battle details">
        {token ? <TokenPanel key={token.id} t={token} onClose={() => setSelected('')} /> : settings && dm ? <Settings b={b} rows={rows} onClose={() => setSettings(false)} /> : (
          <Turns b={b} tokens={shown} onSelect={(t) => { setSelected(t.id); pz.current?.focus((t.col + t.size / 2) * cell + b.offsetX, (t.row + t.size / 2) * cell + b.offsetY) }} onSettings={() => setSettings(true)} />
        )}
      </aside>
    </div>
  )
}

const Grid = memo(function Grid({ b }: { b: Battle }) {
  const s = cellSize(b)
  return (
    <svg className="overlay" width={b.width} height={b.height}>
      <defs>
        <pattern id={`grid-${b.id}`} width={s} height={s} patternUnits="userSpaceOnUse" x={b.offsetX} y={b.offsetY}>
          <path d={`M${s} 0H0V${s}`} fill="none" stroke="#0c1842" strokeOpacity=".55" strokeWidth={Math.max(1, s / 40)} />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#grid-${b.id})`} />
    </svg>
  )
})

/** Painted on a small canvas, because thousands of page elements would be slow. */
function Fog({ b, rows, revealed, dm }: { b: Battle; rows: number; revealed: Set<string>; dm: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const px = Math.min(24, 4000 / Math.max(b.cols, rows))
  const s = cellSize(b)
  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    const { width, height } = ctx.canvas
    ctx.clearRect(0, 0, width, height)
    ctx.fillStyle = '#0b1230'
    ctx.fillRect(0, 0, width, height)
    for (const key of revealed) {
      const [c, r] = key.split(',').map(Number)
      const [x, y] = [c * px + (b.offsetX / s) * px, r * px + (b.offsetY / s) * px]
      ctx.clearRect(Math.floor(x), Math.floor(y), Math.ceil(px) + 1, Math.ceil(px) + 1)
    }
  })
  return <canvas ref={ref} className="overlay" width={Math.round((b.width / s) * px)} height={Math.round((b.height / s) * px)} style={{ width: b.width, height: b.height, opacity: dm ? 0.55 : 1 }} />
}

function Piece({ t, b, pz, on, turn, dim, still, onSelect }: { t: Token; b: Battle; pz: RefObject<PanZoomHandle | null>; on: boolean; turn: boolean; dim: boolean; still: boolean; onSelect: () => void }) {
  const s = cellSize(b)
  const can = editable('tokens', t)
  const [drag, setDrag] = useState<Point | null>(null)
  const start = useRef<{ x: number; y: number; dx: number; dy: number; moved: boolean } | null>(null)
  const hero = t.characterId ? get('characters', t.characterId) : undefined
  const secret = get('secrets', t.id)
  const dm = useStore().me.role === 'dm'
  const [hp, max] = hero ? [hero.hp, hero.maxHp] : dm && secret?.maxHp ? [secret.hp ?? 0, secret.maxHp] : [0, 0]
  const url = useImage(t.image || hero?.portrait || '')
  const clamp = (col: number, row: number) => ({ col: Math.max(0, Math.min(b.cols - t.size, col)), row: Math.max(0, Math.min(b.height / s - t.size, row)) })
  const snap = (n: number) => (t.size < 1 ? Math.round(n * 2) / 2 : Math.round(n))

  const down = (e: PointerEvent<HTMLButtonElement>) => {
    if (still) return
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    const p = pz.current!.toMap(e.clientX, e.clientY)
    start.current = { x: e.clientX, y: e.clientY, dx: p.x - t.col * s, dy: p.y - t.row * s, moved: false }
  }
  const move = (e: PointerEvent) => {
    const st = start.current
    if (!st || !can) return
    if (Math.hypot(e.clientX - st.x, e.clientY - st.y) > 5) st.moved = true
    if (!st.moved) return
    const p = pz.current!.toMap(e.clientX, e.clientY)
    setDrag({ x: (p.x - st.dx) / s, y: (p.y - st.dy) / s })
  }
  const up = () => {
    if (start.current?.moved && drag) update('tokens', t.id, clamp(snap(drag.x), snap(drag.y)))
    start.current = null
    setDrag(null)
  }
  const key = (e: KeyboardEvent) => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
    if (!step || !can) return
    e.preventDefault()
    update('tokens', t.id, clamp(t.col + step[0], t.row + step[1]))
  }
  const [col, row] = drag ? [drag.x, drag.y] : [t.col, t.row]
  const initials = t.name.split(/\s+/).filter((w) => !/^the$/i.test(w)).map((w) => w[0]).slice(0, 2).join('').toUpperCase()
  return (
    <button
      type="button" className={`piece ${on ? 'on' : ''} ${turn ? 'turn' : ''} ${drag ? 'dragging' : ''} ${dim || t.visibility === 'dm' ? 'dim' : ''} ${hp === 0 && max > 0 ? 'down' : ''}`}
      style={{ left: col * s + b.offsetX, top: row * s + b.offsetY, width: t.size * s, height: t.size * s, fontSize: t.size * s * 0.34, '--tc': t.color } as React.CSSProperties}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClick={() => !still && onSelect()} onKeyDown={key}
      aria-label={`${t.name}${can ? ', arrow keys move it' : ''}`}
    >
      <span className="face">{url ? <Cropped url={url} crop={t.image ? t.crop : hero?.crop} /> : initials}</span>
      {max > 0 && <span className="hpbar"><i style={{ width: `${Math.min(100, (100 * hp) / max)}%` }} /></span>}
      {t.conditions.length > 0 && <span className="cond" title={t.conditions.join(', ')}>{t.conditions.length}</span>}
    </button>
  )
}

function Turns({ b, tokens, onSelect, onSettings }: { b: Battle; tokens: Token[]; onSelect: (t: Token) => void; onSettings: () => void }) {
  const { me } = useStore()
  const dm = me.role === 'dm'
  const [adding, setAdding] = useState(false)
  const secret = (dm && get('secrets', b.id)?.body) || ''
  const official = useOfficial(dm).list
  const order = [...tokens].sort(byInitiative)
  const inOrder = order.filter((t) => t.initiative !== null)
  const step = (by: 1 | -1) => {
    if (!inOrder.length) return
    const at = inOrder.findIndex((t) => t.id === b.turn)
    const next = at < 0 ? 0 : at + by
    const round = next >= inOrder.length ? b.round + 1 : next < 0 ? Math.max(1, b.round - 1) : b.round
    update('battles', b.id, { turn: inOrder[(next + inOrder.length) % inOrder.length].id, round })
  }
  const rollAll = () =>
    tokens.filter((t) => t.initiative === null).forEach((t) => {
      const hero = t.characterId ? get('characters', t.characterId) : undefined
      const stats = monsterStats(get('secrets', t.id)?.monster ?? '', official)
      const total = rollFor(t.name, 'Initiative', d20(hero ? initiative(hero) : stats ? monsterInitiative(stats) : 0), false, t.visibility === 'dm')
      update('tokens', t.id, { initiative: total })
    })
  return (
    <>
      <div className="panel-head">
        <h2>Round {b.round}</h2>
        {b.visibility === 'dm' && <DmTag />}
        {dm && <IconButton icon="gear" label="Battle map settings" onClick={onSettings} />}
      </div>
      {dm && (
        <div className="row turn-row">
          <IconButton icon="back" label="Previous turn" onClick={() => step(-1)} />
          <button type="button" className="btn primary" onClick={() => step(1)} disabled={!inOrder.length}>Next turn <Icon name="next" size={18} /></button>
        </div>
      )}
      <ol className="turns">
        {order.map((t) => (
          <li key={t.id} className={b.turn === t.id ? 'now' : ''} aria-current={b.turn === t.id ? 'step' : undefined}>
            <button type="button" onClick={() => onSelect(t)}>
              <b>{t.initiative ?? '–'}</b>
              <Avatar name={t.name.replace(/^the /i, '')} color={t.color} image={t.image || get('characters', t.characterId)?.portrait || ''} crop={t.image ? t.crop : get('characters', t.characterId)?.crop} size={36} />
              <span>{t.name}{t.conditions.length > 0 && <small>{t.conditions.join(', ')}</small>}</span>
              {t.visibility === 'dm' && <Icon name="hidden" size={16} />}
            </button>
          </li>
        ))}
      </ol>
      {!tokens.length && <p className="hint">No tokens on this map yet.</p>}
      {dm && (
        <div className="row">
          {tokens.some((t) => t.initiative === null) && <button type="button" className="btn small" onClick={rollAll}><Icon name="die" size={16} /> Roll missing initiative</button>}
          {inOrder.length > 0 && <button type="button" className="btn small" onClick={() => { tokens.forEach((t) => update('tokens', t.id, { initiative: null })); update('battles', b.id, { round: 1, turn: '' }) }}>Start over</button>}
          <button type="button" className="btn small" onClick={() => setAdding(!adding)} aria-expanded={adding}><Icon name="plus" size={16} /> Token</button>
        </div>
      )}
      {adding && <AddToken b={b} tokens={tokens} />}
      {b.body && <Markdown text={b.body} />}
      {secret && <section className="secret"><DmTag /><Markdown text={secret} /></section>}
      <LinkedFrom page={`battle-${b.id}`} />
    </>
  )
}

function AddToken({ b, tokens }: { b: Battle; tokens: Token[] }) {
  const [name, setName] = useState('')
  const [hp, setHp] = useState('')
  const [count, setCount] = useState('1')
  const [from, setFrom] = useState('')
  const official = useOfficial(true).list
  const monsters = visible('notes').filter((n) => n.kind === 'monster').sort((a, b) => a.title.localeCompare(b.title))
  const missing = visible('characters').filter((c) => !tokens.some((t) => t.characterId === c.id))
  const rows = Math.floor(b.height / cellSize(b))
  /** First free square, starting from the top left. */
  const spots = () => {
    const squares = (col: number, row: number, size: number) => Array.from({ length: Math.ceil(size) ** 2 }, (_, i) => `${Math.floor(col) + (i % Math.ceil(size))},${Math.floor(row) + Math.floor(i / Math.ceil(size))}`)
    const used = new Set(tokens.flatMap((t) => squares(t.col, t.row, t.size)))
    return (size = 1) => {
      for (let r = 0; r + size <= rows; r++) for (let c = 0; c + size <= b.cols; c++) {
        const wanted = squares(c, r, size)
        if (wanted.some((k) => used.has(k))) continue
        wanted.forEach((k) => used.add(k))
        return { col: c, row: r }
      }
      return { col: 0, row: 0 }
    }
  }
  const base = { by: me().id, updated: 0, battleId: b.id, size: 1, image: '', initiative: null, conditions: [] }
  const addCreatures = () => {
    const n = Math.max(1, Math.min(20, Math.floor(Number(count) || 1)))
    const spot = spots()
    const monster = monsters.find((m) => m.id === from)
    const size = SIZES[monsterStats(from, official)?.size ?? 'Medium']
    for (let i = 0; i < n; i++) {
      const id = newId()
      const max = Math.max(0, Math.floor(Number(hp) || 0))
      put('tokens', { ...base, id, visibility: 'dm', characterId: '', name: `${name.trim() || 'Creature'}${n > 1 ? ` ${i + 1}` : ''}`, color: COLORS[(tokens.length + 2) % COLORS.length], size, image: monster?.portrait ?? '', ...(monster?.crop && { crop: monster.crop }), ...spot(size) })
      if (max || from) putSecret(id, { hp: max, maxHp: max, ...(from && { monster: from }) })
    }
    setName('')
    setFrom('')
    setHp('')
  }
  return (
    <div className="add-token">
      {missing.map((c) => <button key={c.id} type="button" className="btn small" onClick={() => put('tokens', { ...base, id: newId(), visibility: 'party', characterId: c.id, name: c.name, color: c.color, ...spots()() })}><Icon name="plus" size={16} /> {c.name}</button>)}
      <form className="form" onSubmit={(e) => { e.preventDefault(); addCreatures() }}>
        {(monsters.length > 0 || official.length > 0) && (
          <Field label="Monster" wide>{(f) => (
            <select id={f} value={from} onChange={(e) => { const m = [...monsters, ...official].find((x) => x.id === e.target.value); setFrom(m?.id ?? ''); setName(m?.title ?? ''); setHp(m ? String(monsterStats(m.id, official)?.hp ?? '') : '') }}>
              <option value="">None, type one below</option>
              {monsters.length > 0 && <optgroup label="Yours">{monsters.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}</optgroup>}
              <optgroup label="Official">{official.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}</optgroup>
            </select>
          )}</Field>
        )}
        <Field label="Creature" wide>{(f) => <input id={f} type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Goblin" />}</Field>
        <Field label="Hit points">{(f) => <input id={f} type="number" min={0} value={hp} onChange={(e) => setHp(e.target.value)} />}</Field>
        <Field label="How many">{(f) => <input id={f} type="number" min={1} max={20} value={count} onChange={(e) => setCount(e.target.value)} />}</Field>
        <div className="wide"><button className="btn">Add hidden from players</button></div>
      </form>
    </div>
  )
}

function TokenPanel({ t, onClose }: { t: Token; onClose: () => void }) {
  const { me } = useStore()
  const dm = me.role === 'dm'
  const can = editable('tokens', t)
  const [amount, setAmount] = useState('')
  const [error, setError] = useState('')
  const hero = t.characterId ? get('characters', t.characterId) : undefined
  const secret = get('secrets', t.id)
  const stats = monsterStats(secret?.monster ?? '', useOfficial(dm).list)
  const n = Math.max(0, Math.floor(Number(amount) || 0))
  const hurt = (sign: 1 | -1) => {
    if (hero) update('characters', hero.id, sign < 0 ? applyDamage(hero, n) : applyHealing(hero, n))
    else putSecret(t.id, { hp: Math.max(0, Math.min(secret?.maxHp ?? 0, (secret?.hp ?? 0) + sign * n)) })
    setAmount('')
  }
  const hp = hero ? [hero.hp, hero.maxHp] : dm && secret?.maxHp ? [secret.hp ?? 0, secret.maxHp] : null
  return (
    <>
      <div className="panel-head">
        <Avatar name={t.name.replace(/^the /i, '')} color={t.color} image={t.image || hero?.portrait || ''} crop={t.image ? t.crop : hero?.crop} />
        <h2>{t.name}</h2>
        <IconButton icon="close" label="Back to turn order" onClick={onClose} />
      </div>
      {hp && <p className="hp-line"><b>{hp[0]}</b> / {hp[1]} hit points{hero && hero.tempHp > 0 && `, +${hero.tempHp} temporary`}</p>}
      {hp && can && (
        <div className="row nowrap">
          <input type="number" min={0} id="token-hp" aria-label="Amount of damage or healing" placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <button type="button" className="btn small" disabled={!n} onClick={() => hurt(-1)}>Damage</button>
          <button type="button" className="btn small" disabled={!n} onClick={() => hurt(1)}>Heal</button>
        </div>
      )}
      {stats && <details open><summary>Stat block</summary><StatBlock name={t.name} stats={stats} hidden={t.visibility === 'dm'} /></details>}
      {hero && <a className="btn" href={`#character-${hero.id}`}>Open character sheet</a>}
      {t.conditions.length > 0 && !can && <p>{t.conditions.join(', ')}</p>}
      {can && (
        <div className="form">
          <Field label="Initiative">{(f) => <input id={f} type="number" value={t.initiative ?? ''} onChange={(e) => update('tokens', t.id, { initiative: e.target.value === '' ? null : Number(e.target.value) })} />}</Field>
          {dm && (
            <>
              <Field label="Size">{(f) => <select id={f} value={t.size} onChange={(e) => update('tokens', t.id, { size: Number(e.target.value) })}>{[[0.5, 'Tiny'], [1, 'Small or medium'], [2, 'Large'], [3, 'Huge'], [4, 'Gargantuan']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}</Field>
              <div className="field wide"><span className="label">Who can see this token</span><VisibilityToggle value={t.visibility} onChange={(visibility) => update('tokens', t.id, { visibility })} /></div>
              <Field label="Name" wide>{(f) => <TextInput id={f} value={t.name} onSave={(name) => update('tokens', t.id, { name: name.trim() || 'Token' })} />}</Field>
              {!hero && <Field label="Hit point maximum">{(f) => <NumberInput id={f} min={0} value={secret?.maxHp ?? 0} onSave={(maxHp) => putSecret(t.id, { maxHp, hp: secret?.hp === undefined || secret.hp === secret.maxHp ? maxHp : Math.min(secret.hp, maxHp) })} />}</Field>}
              <Field label="Color">{(f) => <input id={f} type="color" value={t.color} onChange={(e) => update('tokens', t.id, { color: e.target.value })} />}</Field>
            </>
          )}
          <fieldset className="wide conditions">
            <legend>Conditions</legend>
            {CONDITIONS.map((c) => {
              const on = t.conditions.includes(c)
              return <button key={c} type="button" aria-pressed={on} onClick={() => update('tokens', t.id, { conditions: on ? t.conditions.filter((x) => x !== c) : [...t.conditions, c] })}>{c}</button>
            })}
          </fieldset>
          {dm && (
            <div className="wide row">
              <FileButton label="Picture" accept="image/*" onFile={(f) => saveImage(f, 500).then((i) => { update('tokens', t.id, { image: i.image, crop: CENTERED }); setError('') }, (e) => setError(e.message))} />
              <DeleteButton what="token" onDelete={() => { remove('tokens', t.id); onClose() }} />
            </div>
          )}
          {error && <p className="error wide" role="alert">{error}</p>}
        </div>
      )}
    </>
  )
}

function Settings({ b, rows, onClose }: { b: Battle; rows: number; onClose: () => void }) {
  const save = (patch: Partial<Battle>) => update('battles', b.id, patch)
  const campaign = get('campaign', 'main')
  useStore()
  return (
    <div className="form">
      <div className="panel-head wide"><h2>Battle settings</h2><IconButton icon="close" label="Close" onClick={onClose} /></div>
      <Field label="Name" wide>{(f) => <TitleInput id={f} page={`battle-${b.id}`} value={b.name} onSave={(name) => save({ name: name.trim() || 'Battle' })} />}</Field>
      <Field label="Description" wide>{(f) => <TextInput id={f} multiline rows={5} value={b.body ?? ''} placeholder="Type [[ to link to another page." onSave={(body) => save({ body })} />}</Field>
      <Field label="DM notes, never shown to players" wide>{(f) => <TextInput id={f} multiline rows={3} value={get('secrets', b.id)?.body ?? ''} onSave={(body) => putSecret(b.id, { body })} />}</Field>
      <div className="field wide"><span className="label">Who can see this map</span><VisibilityToggle value={b.visibility} onChange={(visibility) => save({ visibility })} /></div>
      <label className="check wide"><input type="checkbox" checked={campaign?.activeBattle === b.id} onChange={(e) => update('campaign', 'main', { activeBattle: e.target.checked ? b.id : '' })} /> Show on the front page as the current battle</label>
      <Field label="Squares across">{(f) => <NumberInput id={f} min={2} max={300} value={b.cols} onSave={(cols) => save({ cols })} />}</Field>
      <Field label="Feet per square">{(f) => <NumberInput id={f} min={1} max={1000} value={b.feet} onSave={(feet) => save({ feet })} />}</Field>
      <Field label="Nudge grid right">{(f) => <NumberInput id={f} value={b.offsetX} onSave={(offsetX) => save({ offsetX })} />}</Field>
      <Field label="Nudge grid down">{(f) => <NumberInput id={f} value={b.offsetY} onSave={(offsetY) => save({ offsetY })} />}</Field>
      <label className="check wide"><input type="checkbox" checked={b.showGrid} onChange={(e) => save({ showGrid: e.target.checked })} /> Show the grid</label>
      <label className="check wide"><input type="checkbox" checked={b.fog} onChange={(e) => save({ fog: e.target.checked })} /> Cover unexplored squares</label>
      {b.fog && (
        <div className="wide row">
          <button type="button" className="btn small" onClick={() => save({ revealed: Array.from({ length: Math.ceil(b.cols + 1) * (rows + 1) }, (_, i) => `${i % Math.ceil(b.cols + 1)},${Math.floor(i / Math.ceil(b.cols + 1))}`) })}>Reveal all</button>
          <button type="button" className="btn small" onClick={() => save({ revealed: [] })}>Cover all</button>
        </div>
      )}
      <div className="wide"><DeleteButton what="battle map" onDelete={() => { remove('battles', b.id); go('battles') }} /></div>
    </div>
  )
}
