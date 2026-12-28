import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Icon } from '../components/Icon'
import { LinkedFrom, TitleInput } from '../components/Links'
import { PanZoom, type PanZoomHandle } from '../components/PanZoom'
import { DeleteButton, DmTag, Empty, Field, FileButton, IconButton, Markdown, TextInput, VisibilityToggle } from '../components/ui'
import { saveImage, useImage } from '../lib/images'
import { markerLink } from '../lib/links'
import { newId } from '../lib/rules'
import { go } from '../lib/router'
import { editable, get, put, putSecret, remove, update, useStore, visible } from '../lib/store'
import type { Marker, MarkerIcon, WorldMap } from '../lib/types'

const ICONS: MarkerIcon[] = ['town', 'castle', 'port', 'camp', 'ruin', 'cave', 'danger', 'quest', 'note']

/** `marker` is a marker to open, from a link to it. */
export function Maps({ id, marker = '' }: { id: string; marker?: string }) {
  const { me } = useStore()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const maps = visible('maps')
  const map = id ? maps.find((m) => m.id === id) : maps[0]

  const upload = async (file: File) => {
    setError('')
    setBusy(true)
    try {
      const img = await saveImage(file)
      const mid = newId()
      put('maps', { id: mid, by: me.id, updated: 0, visibility: 'dm', name: file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '), ...img })
      go('map', mid)
    } catch (e) {
      setError(e instanceof Error ? e.message : "That map couldn't be added.")
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="stage">
      <header className="stage-bar">
        <h1>World maps</h1>
        {maps.length > 0 && (
          <select id="map-pick" aria-label="Map" value={map?.id ?? ''} onChange={(e) => go('map', e.target.value)}>
            {!map && <option value="">Pick a map</option>}
            {maps.map((m) => <option key={m.id} value={m.id}>{m.name}{m.visibility === 'dm' ? ' (DM only)' : ''}</option>)}
          </select>
        )}
        {me.role === 'dm' && <FileButton label={busy ? 'Adding…' : 'Add map'} accept="image/*" onFile={upload} />}
        {error && <p className="error" role="alert">{error}</p>}
      </header>
      {map ? <MapView key={map.id} map={map} open={marker} /> : <Empty title={id ? "This map isn't available" : 'No maps yet'}><p>{me.role === 'dm' ? 'Add a picture of your world, a region or a town.' : 'Your DM has not shared a map yet.'}</p></Empty>}
    </div>
  )
}

function MapView({ map, open }: { map: WorldMap; open: string }) {
  const { me } = useStore()
  const url = useImage(map.image)
  const pz = useRef<PanZoomHandle>(null)
  const [selected, setSelected] = useState('')
  const [placing, setPlacing] = useState(false)
  const [settings, setSettings] = useState(false)
  const [editing, setEditing] = useState(false)
  const [search, setSearch] = useState('')
  const markers = visible('markers').filter((m) => m.mapId === map.id)
  const marker = markers.find((m) => m.id === selected)
  const dm = me.role === 'dm'
  const secret = (dm && get('secrets', map.id)?.body) || ''
  useEffect(() => {
    const m = get('markers', open)
    if (!m) return
    select(m.id)
    pz.current?.focus(m.x * map.width, m.y * map.height)
  }, [open])

  const select = (id: string, edit = false) => {
    setSelected(id)
    setEditing(edit)
    setSettings(false)
  }
  const tap = (p: { x: number; y: number }) => {
    if (!placing) return select('')
    if (p.x < 0 || p.y < 0 || p.x > map.width || p.y > map.height) return
    const id = newId()
    put('markers', { id, by: me.id, updated: 0, mapId: map.id, visibility: dm ? 'dm' : 'party', x: p.x / map.width, y: p.y / map.height, icon: 'note', title: 'New marker', body: '', linkNote: '', linkMap: '' })
    setPlacing(false)
    select(id, true)
  }
  const found = markers.filter((m) => m.title.toLowerCase().includes(search.trim().toLowerCase())).sort((a, b) => a.title.localeCompare(b.title))
  return (
    <div className="stage-body">
      <div className="canvas">
        <PanZoom ref={pz} width={map.width} height={map.height} label={`${map.name}. Drag to move, scroll to zoom.`} onTap={tap}>
          {url && <img src={url} alt="" draggable={false} style={{ width: map.width, height: map.height }} />}
          {markers.map((m) => <Pin key={m.id} marker={m} map={map} on={m.id === selected} pz={pz} onSelect={() => select(m.id)} />)}
        </PanZoom>
        <div className="tools">
          <button type="button" className={`btn ${placing ? 'accent' : 'primary'}`} aria-pressed={placing} onClick={() => setPlacing(!placing)}>
            <Icon name={placing ? 'close' : 'plus'} size={18} /> {placing ? 'Cancel' : 'Add marker'}
          </button>
          {placing && <span className="tip">Press the map where the marker goes</span>}
        </div>
      </div>
      <aside className="panel" aria-label="Map details">
        {marker ? (
          <MarkerPanel key={marker.id} marker={marker} editing={editing} setEditing={setEditing} onClose={() => select('')} />
        ) : settings ? (
          <div className="form">
            <div className="panel-head wide"><h2>Map settings</h2><IconButton icon="close" label="Close" onClick={() => setSettings(false)} /></div>
            <Field label="Name" wide>{(f) => <TitleInput id={f} page={`map-${map.id}`} value={map.name} onSave={(name) => update('maps', map.id, { name: name.trim() || 'Map' })} />}</Field>
            <Field label="Description" wide>{(f) => <TextInput id={f} multiline rows={5} value={map.body ?? ''} placeholder="Type [[ to link to another page." onSave={(body) => update('maps', map.id, { body })} />}</Field>
            <Field label="DM notes, never shown to players" wide>{(f) => <TextInput id={f} multiline rows={3} value={secret} onSave={(body) => putSecret(map.id, { body })} />}</Field>
            <div className="field wide"><span className="label">Who can see this map</span><VisibilityToggle value={map.visibility} onChange={(visibility) => update('maps', map.id, { visibility })} /></div>
            <div className="wide"><DeleteButton what="map and its markers" onDelete={() => { remove('maps', map.id); go('maps') }} /></div>
          </div>
        ) : (
          <>
            <div className="panel-head"><h2>Places</h2>{map.visibility === 'dm' && <DmTag />}{dm && <IconButton icon="gear" label="Map settings" onClick={() => setSettings(true)} />}</div>
            {map.body && <Markdown text={map.body} />}
            {secret && <section className="secret"><DmTag /><Markdown text={secret} /></section>}
            <input type="search" id="marker-search" aria-label="Search places" placeholder="Search places" value={search} onChange={(e) => setSearch(e.target.value)} />
            <ul className="places">
              {found.map((m) => (
                <li key={m.id}>
                  <button type="button" onClick={() => { select(m.id); pz.current?.focus(m.x * map.width, m.y * map.height) }}>
                    <Icon name={m.icon} /> <span>{m.title}</span> {m.visibility === 'dm' && <Icon name="hidden" size={16} />}
                  </button>
                </li>
              ))}
            </ul>
            {!found.length && <p className="hint">{markers.length ? 'No places match.' : 'No markers yet. Add the first one on the map.'}</p>}
            <LinkedFrom page={`map-${map.id}`} />
          </>
        )}
      </aside>
    </div>
  )
}

function Pin({ marker: m, map, on, pz, onSelect }: { marker: Marker; map: WorldMap; on: boolean; pz: React.RefObject<PanZoomHandle | null>; onSelect: () => void }) {
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null)
  const start = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  const can = editable('markers', m)
  const pos = drag ?? m
  const down = (e: PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    start.current = { x: e.clientX, y: e.clientY, moved: false }
  }
  const move = (e: PointerEvent) => {
    const s = start.current
    if (!s || !can) return
    if (Math.hypot(e.clientX - s.x, e.clientY - s.y) > 6) s.moved = true
    if (!s.moved) return
    const p = pz.current!.toMap(e.clientX, e.clientY)
    setDrag({ x: Math.max(0, Math.min(1, p.x / map.width)), y: Math.max(0, Math.min(1, p.y / map.height)) })
  }
  const up = () => {
    if (start.current?.moved && drag) update('markers', m.id, drag)
    start.current = null
    setDrag(null)
  }
  return (
    <button
      type="button" className={`pin ${m.visibility} ${on ? 'on' : ''}`} style={{ left: `${pos.x * 100}%`, top: `${pos.y * 100}%` }}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClick={onSelect}
      aria-label={`${m.title}${m.visibility === 'dm' ? ', DM only' : ''}`}
    >
      <span className="pin-head"><Icon name={m.icon} size={18} /></span>
      <span className="pin-name">{m.title}</span>
    </button>
  )
}

function MarkerPanel({ marker: m, editing, setEditing, onClose }: { marker: Marker; editing: boolean; setEditing: (e: boolean) => void; onClose: () => void }) {
  const { me } = useStore()
  const dm = me.role === 'dm'
  const secret = get('secrets', m.id)?.body ?? ''
  /** Pages a marker can open, by the kind of page. */
  const pages: [string, [string, string][]][] = [
    ...([['Notes', ['session', 'lore']], ['NPCs', ['npc']], ['Monsters', ['monster']], ['Items', ['item']]] as const).map(([label, kinds]): [string, [string, string][]] => [label, visible('notes').filter((n) => (kinds as readonly string[]).includes(n.kind)).map((n) => [n.id, n.title])]),
    ['Characters', visible('characters').map((c) => [`character-${c.id}`, c.name])],
    ['Battle maps', visible('battles').map((b) => [`battle-${b.id}`, b.name])],
  ]
  const maps = visible('maps').filter((x) => x.id !== m.mapId)
  const page = markerLink(m.linkNote)
  const sub = maps.find((x) => x.id === m.linkMap)
  const save = (patch: Partial<Marker>) => update('markers', m.id, patch)
  return (
    <>
      <div className="panel-head">
        <h2>{m.title}</h2>
        {editable('markers', m) && <IconButton icon="edit" label={editing ? 'Stop editing' : 'Edit marker'} active={editing} onClick={() => setEditing(!editing)} />}
        <IconButton icon="close" label="Back to places" onClick={onClose} />
      </div>
      {editing ? (
        <div className="form">
          <Field label="Name" wide>{(f) => <TitleInput id={f} page={`marker-${m.id}`} value={m.title} onSave={(title) => save({ title: title.trim() || 'Marker' })} />}</Field>
          <div className="field wide">
            <span className="label">Icon</span>
            <div className="icon-pick">{ICONS.map((i) => <IconButton key={i} icon={i} label={i} active={m.icon === i} onClick={() => save({ icon: i })} />)}</div>
          </div>
          {dm && <div className="field wide"><span className="label">Who can see this marker</span><VisibilityToggle value={m.visibility} onChange={(visibility) => save({ visibility })} /></div>}
          <Field label="Note" wide>{(f) => <TextInput id={f} multiline rows={5} value={m.body} onSave={(body) => save({ body })} />}</Field>
          {dm && <Field label="DM notes, never shown to players" wide>{(f) => <TextInput id={f} multiline rows={3} value={secret} onSave={(body) => putSecret(m.id, { body })} />}</Field>}
          <Field label="Opens page" wide>{(f) => <select id={f} value={m.linkNote} onChange={(e) => save({ linkNote: e.target.value })}><option value="">None</option>{pages.map(([label, list]) => list.length > 0 && <optgroup key={label} label={label}>{list.sort((a, b) => a[1].localeCompare(b[1])).map(([v, name]) => <option key={v} value={v}>{name}</option>)}</optgroup>)}</select>}</Field>
          <Field label="Opens map" wide>{(f) => <select id={f} value={m.linkMap} onChange={(e) => save({ linkMap: e.target.value })}><option value="">None</option>{maps.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>}</Field>
          <div className="wide row"><button type="button" className="btn primary" onClick={() => setEditing(false)}>Done</button><DeleteButton what="marker" onDelete={() => { remove('markers', m.id); onClose() }} /></div>
        </div>
      ) : (
        <>
          {m.visibility === 'dm' && <DmTag />}
          {m.body ? <Markdown text={m.body} /> : <p className="hint">No note on this marker yet.</p>}
          {dm && secret && <section className="secret"><DmTag /><Markdown text={secret} /></section>}
          <div className="row">
            {page && <a className="btn" href={`#${page.ref}`}><Icon name={page.icon} size={18} /> {page.title}</a>}
            {sub && <a className="btn" href={`#map-${sub.id}`}><Icon name="map" size={18} /> {sub.name}</a>}
          </div>
          <LinkedFrom page={`marker-${m.id}`} />
        </>
      )}
    </>
  )
}
