import { useState } from 'react'
import { Icon } from '../components/Icon'
import { LinkedFrom, TitleInput } from '../components/Links'
import { DeleteButton, DmTag, Empty, Field, formatDate, Markdown, TextInput, today, VisibilityToggle } from '../components/ui'
import { newId } from '../lib/rules'
import { go } from '../lib/router'
import { editable, get, put, putSecret, remove, update, useStore, visible } from '../lib/store'
import { branch, noteTree, type NoteTree } from '../lib/tree'
import type { Note } from '../lib/types'

export function Notes({ id }: { id: string }) {
  const { me } = useStore()
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState('')
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set())
  const all = visible('notes').filter((n) => n.kind === 'session' || n.kind === 'lore')
  const q = search.trim().toLowerCase()
  const match = all.filter((n) => !q || `${n.title} ${n.body} ${me.role === 'dm' ? get('secrets', n.id)?.body ?? '' : ''}`.toLowerCase().includes(q))
  const tree = noteTree(all)
  const found = noteTree(match)
  const sessions = found.roots.filter((n) => n.kind === 'session').sort((a, b) => b.number - a.number)
  const lore = found.roots.filter((n) => n.kind === 'lore').sort((a, b) => a.title.localeCompare(b.title))
  const note = id ? all.find((n) => n.id === id) : undefined

  const create = (kind: 'session' | 'lore', parent = '') => {
    const nid = newId()
    const number = kind === 'session' ? Math.max(0, ...all.filter((n) => n.kind === 'session').map((n) => n.number)) + 1 : 0
    // DM notes start hidden, so nothing is revealed by accident.
    put('notes', { id: nid, by: me.id, updated: 0, visibility: me.role === 'dm' ? 'dm' : 'party', kind, title: kind === 'session' ? `Session ${number}` : parent ? 'New subnote' : 'New page', number, date: kind === 'session' ? today() : '', body: '', ...(parent && { parent }) })
    setClosed((c) => new Set([...c].filter((x) => x !== parent)))
    setEditing(nid)
    setSearch('')
    go('note', nid)
  }
  const list = (items: Note[]) => (
    <ul className="note-list">
      {items.map((n) => {
        const kids = found.children(n.id)
        const open = Boolean(q) || !closed.has(n.id)
        const main = q && found.roots.includes(n) ? get('notes', n.parent ?? '') : undefined
        return (
          <li key={n.id}>
            <div className="note-row">
              <a href={`#note-${n.id}`} aria-current={n.id === id ? 'page' : undefined}>
                <span>{n.kind === 'session' && <b>{n.number}</b>} {n.title}{main && <small>in {main.title}</small>}</span>
                {n.visibility === 'dm' && <Icon name="hidden" size={16} />}
              </a>
              {kids.length > 0 && !q && (
                <button type="button" className={`icon-btn fold ${open ? 'open' : ''}`} aria-expanded={open} aria-label={`Subnotes of ${n.title}`} title={open ? 'Hide subnotes' : 'Show subnotes'} onClick={() => setClosed((c) => { const next = new Set(c); if (!next.delete(n.id)) next.add(n.id); return next })}>
                  <Icon name="next" size={18} />
                </button>
              )}
            </div>
            {kids.length > 0 && open && list(kids)}
          </li>
        )
      })}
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
          <NoteView key={note.id} note={note} tree={tree} all={all} onAdd={() => create('lore', note.id)} editing={editing === note.id} setEditing={(on) => setEditing(on ? note.id : '')} />
        ) : id ? (
          <Empty title="This page isn't available"><p>It may have been deleted, or it isn't shared with you.</p></Empty>
        ) : (
          <Empty title="Pick a note to read"><p>To link to any note, NPC, monster, item, character or map, type [[ while editing and pick it.</p></Empty>
        )}
      </div>
    </div>
  )
}

function NoteView({ note, tree, all, onAdd, editing, setEditing }: { note: Note; tree: NoteTree; all: Note[]; onAdd: () => void; editing: boolean; setEditing: (on: boolean) => void }) {
  const { me } = useStore()
  const secret = get('secrets', note.id)?.body ?? ''
  const dm = me.role === 'dm'
  const subnotes = tree.children(note.id)
  const main = all.find((n) => n.id === note.parent)
  const inside = editing ? branch(tree, note.id) : undefined
  const erase = () => {
    // Subnotes are kept, one level up. Those of other people move up by themselves.
    subnotes.filter((n) => editable('notes', n)).forEach((n) => update('notes', n.id, { parent: main?.id ?? '' }))
    remove('notes', note.id)
    go(main ? 'note' : 'notes', main?.id)
  }
  return (
    <article className="note">
      <a className="back" href="#notes"><Icon name="back" size={18} /> All notes</a>
      <div className="toolbar">
        <p className="meta">{note.kind === 'session' ? `Session ${note.number}, ${formatDate(note.date)}` : main ? 'Subnote' : 'World and lore'}{main && <> of <a href={`#note-${main.id}`}>{main.title}</a></>}</p>
        {!editing && note.visibility === 'dm' && <DmTag />}
        {editable('notes', note) && (
          <button type="button" className={`btn ${editing ? 'primary' : ''}`} onClick={() => setEditing(!editing)}>
            {editing ? 'Done' : <><Icon name="edit" size={18} /> Edit</>}
          </button>
        )}
      </div>
      {editing ? (
        <div className="form">
          <Field label="Title" wide>{(f) => <TitleInput id={f} page={`note-${note.id}`} value={note.title} onSave={(title) => update('notes', note.id, { title: title.trim() || 'Untitled' })} />}</Field>
          {note.kind === 'session' && (
            <>
              <Field label="Session number">{(f) => <input id={f} type="number" min={0} value={note.number} onChange={(e) => update('notes', note.id, { number: Number(e.target.value) })} />}</Field>
              <Field label="Date played">{(f) => <input id={f} type="date" value={note.date} onChange={(e) => update('notes', note.id, { date: e.target.value })} />}</Field>
            </>
          )}
          <Field label="Main note" wide>{(f) => (
            <select id={f} value={main?.id ?? ''} onChange={(e) => update('notes', note.id, { parent: e.target.value })}>
              <option value="">None, show it at the top level</option>
              {all.filter((n) => !inside?.has(n.id)).sort((a, b) => a.title.localeCompare(b.title)).map((n) => <option key={n.id} value={n.id}>{n.kind === 'session' ? `Session ${n.number}: ` : ''}{n.title}</option>)}
            </select>
          )}</Field>
          {dm && <div className="field wide"><span className="label">Who can see this page</span><VisibilityToggle value={note.visibility} onChange={(visibility) => update('notes', note.id, { visibility })} />{note.visibility === 'party' && main?.visibility === 'dm' && <p className="hint">The main note is hidden from players, so they see this one at the top level.</p>}</div>}
          <Field label="Text" wide>{(f) => <TextInput id={f} multiline rows={16} value={note.body} onSave={(body) => update('notes', note.id, { body })} placeholder="Use **bold** and - lists. Type [[ to link to another page." />}</Field>
          {dm && <Field label="DM notes, never shown to players" wide>{(f) => <TextInput id={f} multiline rows={6} value={secret} onSave={(body) => putSecret(note.id, { body })} />}</Field>}
          <div className="wide"><DeleteButton what="page" onDelete={erase} />{subnotes.length > 0 && <p className="hint">Deleting this page keeps its subnotes.</p>}</div>
        </div>
      ) : (
        <>
          <h1>{note.title}</h1>
          {note.body ? <Markdown text={note.body} /> : <p className="hint">Nothing written yet.</p>}
          {dm && secret && <section className="secret"><DmTag /><Markdown text={secret} /></section>}
        </>
      )}
      {!editing && <LinkedFrom page={`note-${note.id}`} />}
      <section className="subnotes" aria-label="Subnotes">
        <div className="list-head"><h2>Subnotes</h2><button type="button" className="btn small" onClick={onAdd}><Icon name="plus" size={16} /> Subnote</button></div>
        {subnotes.length > 0 && <ul className="note-list">{subnotes.map((n) => <li key={n.id}><a href={`#note-${n.id}`}><span>{n.title}</span>{n.visibility === 'dm' && <Icon name="hidden" size={16} />}</a></li>)}</ul>}
      </section>
    </article>
  )
}
