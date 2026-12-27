import { useState } from 'react'
import { Icon } from '../components/Icon'
import { Avatar, DeleteButton, DmTag, Empty, Field, FileButton, Markdown, TextInput, VisibilityToggle } from '../components/ui'
import { saveImage } from '../lib/images'
import { newId } from '../lib/rules'
import { go } from '../lib/router'
import { editable, get, put, putSecret, remove, update, useStore, visible } from '../lib/store'
import type { Attitude, Fate, Note } from '../lib/types'

const ATTITUDES: Record<Attitude, string> = { unknown: 'Unknown', friendly: 'Friendly', neutral: 'Neutral', hostile: 'Hostile' }
const FATES: Record<Fate, string> = { alive: 'Alive', missing: 'Missing', dead: 'Dead' }
const COLORS: Record<Attitude, string> = { unknown: '#33405f', friendly: '#1d5b52', neutral: '#2f57c9', hostile: '#a62b16' }

const attitude = (n: Note): Attitude => n.attitude ?? 'unknown'
const summary = (n: Note) => [n.species, n.role].filter(Boolean).join(' ')

export function Npcs({ id }: { id: string }) {
  const { me } = useStore()
  const [search, setSearch] = useState('')
  const [only, setOnly] = useState<Attitude | ''>('')
  /** The NPC made a moment ago opens ready to fill in. */
  const [fresh, setFresh] = useState('')
  const all = visible('notes').filter((n) => n.kind === 'npc')
  if (id) {
    const npc = all.find((n) => n.id === id)
    return npc ? <Npc key={npc.id} npc={npc} startEditing={fresh === npc.id} /> : <div className="page"><Empty title="This NPC isn't available"><p>They may have been deleted, or they aren't shared with you.</p><a className="btn" href="#npcs">All NPCs</a></Empty></div>
  }
  const q = search.trim().toLowerCase()
  const found = all
    .filter((n) => (!only || attitude(n) === only) && (!q || `${n.title} ${summary(n)} ${n.place ?? ''} ${n.body} ${get('secrets', n.id)?.body && me.role === 'dm' ? get('secrets', n.id)!.body : ''}`.toLowerCase().includes(q)))
    .sort((a, b) => a.title.localeCompare(b.title))
  const create = () => {
    const nid = newId()
    // As with notes, what the DM adds starts hidden.
    put('notes', { id: nid, by: me.id, updated: 0, visibility: me.role === 'dm' ? 'dm' : 'party', kind: 'npc', title: 'New NPC', number: 0, date: '', body: '' })
    setFresh(nid)
    go('npc', nid)
  }
  return (
    <div className="page">
      <header className="page-head">
        <h1>NPCs</h1>
        <button type="button" className="btn primary" onClick={create}><Icon name="plus" size={18} /> New NPC</button>
      </header>
      {all.length > 0 && (
        <div className="filters">
          <input type="search" id="npc-search" placeholder="Search by name, role or place" aria-label="Search NPCs" value={search} onChange={(e) => setSearch(e.target.value)} />
          <select id="npc-attitude" aria-label="Attitude" value={only} onChange={(e) => setOnly(e.target.value as Attitude | '')}>
            <option value="">Any attitude</option>
            {Object.entries(ATTITUDES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
      )}
      <ul className="roster">
        {found.map((n) => (
          <li key={n.id}>
            <a href={`#npc-${n.id}`} className={n.fate === 'dead' ? 'dead' : ''}>
              <Avatar name={n.title.replace(/^the /i, '')} color={COLORS[attitude(n)]} image={n.portrait ?? ''} size={72} />
              <div>
                <h2>{n.title}</h2>
                {summary(n) && <p>{summary(n)}</p>}
                {n.place && <p className="meta">{n.place}</p>}
                <Tags npc={n} />
              </div>
            </a>
          </li>
        ))}
      </ul>
      {!all.length && <Empty title="No NPCs yet"><p>{me.role === 'dm' ? 'Add the people your party meets. Each one stays hidden until you share them.' : 'Your DM has not shared anyone yet. You can add people you want to remember.'}</p></Empty>}
      {all.length > 0 && !found.length && <p className="hint">Nobody matches.</p>}
    </div>
  )
}

const Tags = ({ npc: n }: { npc: Note }) => (
  <p className="tags">
    {attitude(n) !== 'unknown' && <span className={`tag ${n.attitude}`}>{ATTITUDES[attitude(n)]}</span>}
    {n.fate && n.fate !== 'alive' && <span className="tag">{FATES[n.fate]}</span>}
    {n.visibility === 'dm' && <DmTag />}
  </p>
)

function Npc({ npc: n, startEditing }: { npc: Note; startEditing: boolean }) {
  const { me } = useStore()
  const can = editable('notes', n)
  const [editing, setEditing] = useState(startEditing)
  const [error, setError] = useState('')
  const edit = editing && can
  const dm = me.role === 'dm'
  const secret = get('secrets', n.id)?.body ?? ''
  const markers = visible('markers').filter((m) => m.linkNote === n.id)
  const save = (patch: Partial<Note>) => update('notes', n.id, patch)
  const portrait = async (file: File) => {
    try {
      save({ portrait: (await saveImage(file, 600)).image })
      setError('')
    } catch (e) {
      setError((e as Error).message)
    }
  }
  return (
    <div className="page npc">
      <a className="back" href="#npcs"><Icon name="back" size={18} /> All NPCs</a>
      <header className="sheet-head">
        <Avatar name={n.title.replace(/^the /i, '')} color={COLORS[attitude(n)]} image={n.portrait ?? ''} size={132} />
        <div className="who">
          <h1>{n.title}</h1>
          {summary(n) && <p>{summary(n)}</p>}
          {n.place && <p className="meta">{n.place}</p>}
          <Tags npc={n} />
        </div>
        {can && <button type="button" className={`btn ${edit ? 'primary' : ''}`} onClick={() => setEditing(!edit)}>{edit ? 'Done' : <><Icon name="edit" size={18} /> Edit</>}</button>}
      </header>
      {edit ? (
        <div className="form">
          <Field label="Name">{(f) => <TextInput id={f} value={n.title} onSave={(title) => save({ title: title.trim() || 'Unnamed' })} />}</Field>
          <Field label="Role">{(f) => <TextInput id={f} value={n.role ?? ''} placeholder="Innkeeper" onSave={(role) => save({ role })} />}</Field>
          <Field label="Species">{(f) => <TextInput id={f} value={n.species ?? ''} onSave={(species) => save({ species })} />}</Field>
          <Field label="Where to find them">{(f) => <TextInput id={f} value={n.place ?? ''} onSave={(place) => save({ place })} />}</Field>
          <Field label="Attitude toward the party">{(f) => <select id={f} value={attitude(n)} onChange={(e) => save({ attitude: e.target.value as Attitude })}>{Object.entries(ATTITUDES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>}</Field>
          <Field label="Status">{(f) => <select id={f} value={n.fate ?? 'alive'} onChange={(e) => save({ fate: e.target.value as Fate })}>{Object.entries(FATES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>}</Field>
          {dm && <div className="field wide"><span className="label">Who can see this NPC</span><VisibilityToggle value={n.visibility} onChange={(visibility) => save({ visibility })} /></div>}
          <Field label="What the party knows" wide>{(f) => <TextInput id={f} multiline rows={8} value={n.body} placeholder="Looks, voice, what they want. [[Page title]] links to a note or another NPC." onSave={(body) => save({ body })} />}</Field>
          {dm && <Field label="DM notes, never shown to players" wide>{(f) => <TextInput id={f} multiline rows={5} value={secret} placeholder="Secrets, true motives, stats" onSave={(body) => putSecret(n.id, { body })} />}</Field>}
          <div className="wide row"><FileButton label="Portrait" accept="image/*" onFile={portrait} /><DeleteButton what="NPC" onDelete={() => { remove('notes', n.id); go('npcs') }} /></div>
          {error && <p className="error wide" role="alert">{error}</p>}
        </div>
      ) : (
        <>
          {n.body ? <Markdown text={n.body} /> : <p className="hint">Nothing written yet.</p>}
          {markers.length > 0 && <div className="row places-row">{markers.map((m) => <a key={m.id} className="btn" href={`#map-${m.mapId}`}><Icon name={m.icon} size={18} /> {m.title}</a>)}</div>}
          {dm && secret && <section className="secret"><DmTag /><Markdown text={secret} /></section>}
        </>
      )}
    </div>
  )
}
