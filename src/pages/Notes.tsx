import { useState } from 'react'
import { Icon } from '../components/Icon'
import { DeleteButton, DmTag, Empty, Field, formatDate, Markdown, TextInput, today, VisibilityToggle } from '../components/ui'
import { newId } from '../lib/rules'
import { go } from '../lib/router'
import { editable, get, put, putSecret, remove, update, useStore, visible } from '../lib/store'
import type { Note } from '../lib/types'

export function Notes({ id }: { id: string }) {
  const { me } = useStore()
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState('')
  const all = visible('notes').filter((n) => n.kind !== 'npc')
  const q = search.trim().toLowerCase()
  const match = all.filter((n) => !q || `${n.title} ${n.body} ${me.role === 'dm' ? get('secrets', n.id)?.body ?? '' : ''}`.toLowerCase().includes(q))
  const sessions = match.filter((n) => n.kind === 'session').sort((a, b) => b.number - a.number)
  const lore = match.filter((n) => n.kind === 'lore').sort((a, b) => a.title.localeCompare(b.title))
  const note = id ? all.find((n) => n.id === id) : undefined

  const create = (kind: 'session' | 'lore') => {
    const nid = newId()
    const number = kind === 'session' ? Math.max(0, ...all.filter((n) => n.kind === 'session').map((n) => n.number)) + 1 : 0
    // DM notes start hidden, so nothing is revealed by accident.
    put('notes', { id: nid, by: me.id, updated: 0, visibility: me.role === 'dm' ? 'dm' : 'party', kind, title: kind === 'session' ? `Session ${number}` : 'New page', number, date: kind === 'session' ? today() : '', body: '' })
    setEditing(nid)
    setSearch('')
    go('note', nid)
  }
  const list = (items: Note[]) => (
    <ul className="note-list">
      {items.map((n) => (
        <li key={n.id}>
          <a href={`#note-${n.id}`} aria-current={n.id === id ? 'page' : undefined}>
            <span>{n.kind === 'session' && <b>{n.number}</b>} {n.title}</span>
            {n.visibility === 'dm' && <Icon name="hidden" size={16} />}
          </a>
        </li>
      ))}
    </ul>
  )
  return (
    <div className={`split ${id ? 'has-detail' : ''}`}>
      <nav className="side-list" aria-label="Notes">
        <h1>Notes</h1>
        <input type="search" id="note-search" placeholder="Search notes" aria-label="Search notes" value={search} onChange={(e) => setSearch(e.target.value)} />
        <div className="list-head"><h2>Sessions</h2><button type="button" className="btn small" onClick={() => create('session')}><Icon name="plus" size={16} /> Session</button></div>
        {list(sessions)}
        <div className="list-head"><h2>World and lore</h2><button type="button" className="btn small" onClick={() => create('lore')}><Icon name="plus" size={16} /> Page</button></div>
        {list(lore)}
        {q && !match.length && <p className="hint">Nothing matches "{search}".</p>}
      </nav>
      <div className="detail">
        {note ? (
          <NoteView key={note.id} note={note} editing={editing === note.id} setEditing={(on) => setEditing(on ? note.id : '')} />
        ) : id ? (
          <Empty title="This page isn't available"><p>It may have been deleted, or it isn't shared with you.</p></Empty>
        ) : (
          <Empty title="Pick a note to read"><p>Link pages together by writing [[Page title]] in any note.</p></Empty>
        )}
      </div>
    </div>
  )
}

function NoteView({ note, editing, setEditing }: { note: Note; editing: boolean; setEditing: (on: boolean) => void }) {
  const { me } = useStore()
  const secret = get('secrets', note.id)?.body ?? ''
  const dm = me.role === 'dm'
  return (
    <article className="note">
      <a className="back" href="#notes"><Icon name="back" size={18} /> All notes</a>
      <div className="toolbar">
        <p className="meta">{note.kind === 'session' ? `Session ${note.number}, ${formatDate(note.date)}` : 'World and lore'}</p>
        {!editing && note.visibility === 'dm' && <DmTag />}
        {editable('notes', note) && (
          <button type="button" className={`btn ${editing ? 'primary' : ''}`} onClick={() => setEditing(!editing)}>
            {editing ? 'Done' : <><Icon name="edit" size={18} /> Edit</>}
          </button>
        )}
      </div>
      {editing ? (
        <div className="form">
          <Field label="Title" wide>{(f) => <TextInput id={f} value={note.title} onSave={(title) => update('notes', note.id, { title: title.trim() || 'Untitled' })} />}</Field>
          {note.kind === 'session' && (
            <>
              <Field label="Session number">{(f) => <input id={f} type="number" min={0} value={note.number} onChange={(e) => update('notes', note.id, { number: Number(e.target.value) })} />}</Field>
              <Field label="Date played">{(f) => <input id={f} type="date" value={note.date} onChange={(e) => update('notes', note.id, { date: e.target.value })} />}</Field>
            </>
          )}
          {dm && <div className="field wide"><span className="label">Who can see this page</span><VisibilityToggle value={note.visibility} onChange={(visibility) => update('notes', note.id, { visibility })} /></div>}
          <Field label="Text" wide>{(f) => <TextInput id={f} multiline rows={16} value={note.body} onSave={(body) => update('notes', note.id, { body })} placeholder="Use **bold**, - lists and [[Page title]] links." />}</Field>
          {dm && <Field label="DM notes, never shown to players" wide>{(f) => <TextInput id={f} multiline rows={6} value={secret} onSave={(body) => putSecret(note.id, { body })} />}</Field>}
          <div className="wide"><DeleteButton what="page" onDelete={() => { remove('notes', note.id); go('notes') }} /></div>
        </div>
      ) : (
        <>
          <h1>{note.title}</h1>
          {note.body ? <Markdown text={note.body} /> : <p className="hint">Nothing written yet.</p>}
          {dm && secret && <section className="secret"><DmTag /><Markdown text={secret} /></section>}
        </>
      )}
    </article>
  )
}
