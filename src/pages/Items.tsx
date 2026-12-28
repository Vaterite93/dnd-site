import { useState } from 'react'
import { Icon } from '../components/Icon'
import { LinkedFrom, TitleInput } from '../components/Links'
import { PortraitButtons } from '../components/Portrait'
import { Avatar, DeleteButton, DmTag, Empty, Field, Markdown, NumberInput, TextInput, VisibilityToggle } from '../components/ui'
import { damageExpr } from '../lib/ddb'
import { signed } from '../lib/dice'
import { blankItem, giveItem, ITEM_TYPES, itemLine, RARITIES } from '../lib/items'
import { rollFor } from '../lib/roller'
import { newId } from '../lib/rules'
import { go } from '../lib/router'
import { editable, get, put, putSecret, remove, update, useStore, visible } from '../lib/store'
import type { ItemFacts, Note } from '../lib/types'

const COLORS: Record<string, string> = { '': '#33405f', Common: '#33405f', Uncommon: '#1d5b52', Rare: '#2f57c9', 'Very rare': '#7a4a9e', Legendary: '#8a5a14', Artifact: '#a62b16' }
const facts = (n: Note): ItemFacts => ({ ...blankItem(), ...n.item })
const Picture = ({ n, size }: { n: Note; size: number }) => <Avatar name={n.title.replace(/^the /i, '')} color={COLORS[facts(n).rarity]} image={n.portrait ?? ''} crop={n.crop} size={size} />

export function Items({ id }: { id: string }) {
  const { me } = useStore()
  const [search, setSearch] = useState('')
  const [only, setOnly] = useState('')
  /** The item made a moment ago opens ready to fill in. */
  const [fresh, setFresh] = useState('')
  const all = visible('notes').filter((n) => n.kind === 'item')
  if (id) {
    const item = all.find((n) => n.id === id)
    return item ? <Item key={item.id} n={item} startEditing={fresh === item.id} /> : <div className="page"><Empty title="This item isn't available"><p>It may have been deleted, or it isn't shared with you.</p><a className="btn" href="#items">All items</a></Empty></div>
  }
  const q = search.trim().toLowerCase()
  const found = all
    .filter((n) => (!only || facts(n).type === only) && (!q || `${n.title} ${itemLine(facts(n))} ${n.body}`.toLowerCase().includes(q)))
    .sort((a, b) => a.title.localeCompare(b.title))
  const create = () => {
    const nid = newId()
    // As with notes, what the DM adds starts hidden.
    put('notes', { id: nid, by: me.id, updated: 0, visibility: me.role === 'dm' ? 'dm' : 'party', kind: 'item', title: 'New item', number: 0, date: '', body: '', item: blankItem() })
    setFresh(nid)
    go('item', nid)
  }
  return (
    <div className="page">
      <header className="page-head">
        <h1>Items</h1>
        <button type="button" className="btn primary" onClick={create}><Icon name="plus" size={18} /> New item</button>
      </header>
      {all.length > 0 && (
        <div className="filters">
          <input type="search" id="item-search" placeholder="Search by name or rarity" aria-label="Search items" value={search} onChange={(e) => setSearch(e.target.value)} />
          <select id="item-type" aria-label="Type" value={only} onChange={(e) => setOnly(e.target.value)}><option value="">Any type</option>{ITEM_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
        </div>
      )}
      <ul className="roster">
        {found.map((n) => (
          <li key={n.id}>
            <a href={`#item-${n.id}`}>
              <Picture n={n} size={72} />
              <div>
                <h2>{n.title}</h2>
                <p>{itemLine(facts(n))}</p>
                <p className="tags">{n.visibility === 'dm' && <DmTag />}</p>
              </div>
            </a>
          </li>
        ))}
      </ul>
      {!all.length && <Empty title="No items yet"><p>Build a magic item, potion or piece of gear here, then add it to a character sheet.</p></Empty>}
      {all.length > 0 && !found.length && <p className="hint">Nothing matches.</p>}
    </div>
  )
}

function Item({ n, startEditing }: { n: Note; startEditing: boolean }) {
  const { me } = useStore()
  const dm = me.role === 'dm'
  const can = editable('notes', n)
  const [editing, setEditing] = useState(startEditing)
  const edit = editing && can
  const i = facts(n)
  const secret = (dm && get('secrets', n.id)?.body) || ''
  const save = (patch: Partial<Note>) => update('notes', n.id, patch)
  const set = (patch: Partial<ItemFacts>) => save({ item: { ...facts(get('notes', n.id) ?? n), ...patch } })
  const roll = damageExpr(i.roll)
  const details = [['Damage', i.type === 'Weapon' ? i.damage : ''], ['Magic bonus', i.type === 'Weapon' && i.bonus ? signed(i.bonus) : ''], ['Weight', i.weight], ['Value', i.value]].filter(([, v]) => v)
  return (
    <div className="page npc">
      <a className="back" href="#items"><Icon name="back" size={18} /> All items</a>
      <header className="sheet-head">
        <Picture n={n} size={132} />
        <div className="who">
          <h1>{n.title}</h1>
          <p>{itemLine(i)}</p>
          <p className="tags">{n.visibility === 'dm' && <DmTag />}</p>
        </div>
        {can && <button type="button" className={`btn ${edit ? 'primary' : ''}`} onClick={() => setEditing(!edit)}>{edit ? 'Done' : <><Icon name="edit" size={18} /> Edit</>}</button>}
      </header>
      {edit ? (
        <div className="form">
          <Field label="Name" wide>{(f) => <TitleInput id={f} page={`item-${n.id}`} value={n.title} onSave={(title) => save({ title: title.trim() || 'Unnamed' })} />}</Field>
          <Field label="Type">{(f) => <select id={f} value={i.type} onChange={(e) => set({ type: e.target.value, ...(['Potion', 'Scroll'].includes(e.target.value) && { usedUp: true }) })}>{ITEM_TYPES.map((t) => <option key={t}>{t}</option>)}</select>}</Field>
          <Field label="Rarity">{(f) => <select id={f} value={i.rarity} onChange={(e) => set({ rarity: e.target.value })}><option value="">Not magical</option>{RARITIES.map((r) => <option key={r}>{r}</option>)}</select>}</Field>
          {i.type === 'Weapon' && (
            <>
              <Field label="Damage">{(f) => <TextInput id={f} value={i.damage} placeholder="1d8 slashing" onSave={(damage) => set({ damage })} />}</Field>
              <Field label="Magic bonus">{(f) => <NumberInput id={f} min={0} max={10} value={i.bonus} onSave={(bonus) => set({ bonus })} />}</Field>
              <Field label="Attacks with">{(f) => <select id={f} value={i.ability} onChange={(e) => set({ ability: e.target.value as ItemFacts['ability'] })}><option value="str">Strength</option><option value="dex">Dexterity</option><option value="finesse">Finesse, the better of the two</option></select>}</Field>
            </>
          )}
          <Field label="Dice to roll when used">{(f) => <TextInput id={f} value={i.roll} placeholder="2d4+2 healing" onSave={(v) => set({ roll: v })} />}</Field>
          <Field label="Weight">{(f) => <TextInput id={f} value={i.weight} placeholder="1 lb." onSave={(weight) => set({ weight })} />}</Field>
          <Field label="Value">{(f) => <TextInput id={f} value={i.value} placeholder="50 gp" onSave={(value) => set({ value })} />}</Field>
          <label className="check wide"><input type="checkbox" checked={i.attunement} onChange={(e) => set({ attunement: e.target.checked })} /> Requires attunement</label>
          <label className="check wide"><input type="checkbox" checked={i.usedUp} onChange={(e) => set({ usedUp: e.target.checked })} /> Used up, like a potion or scroll</label>
          {dm && <div className="field wide"><span className="label">Who can see this item</span><VisibilityToggle value={n.visibility} onChange={(visibility) => save({ visibility })} /></div>}
          <Field label="Description" wide>{(f) => <TextInput id={f} multiline rows={6} value={n.body} placeholder="What it looks like and what it does. Type [[ to link to another page." onSave={(body) => save({ body })} />}</Field>
          {dm && <Field label="DM notes, never shown to players" wide>{(f) => <TextInput id={f} multiline rows={4} value={secret} placeholder="Curses, history, true powers" onSave={(body) => putSecret(n.id, { body })} />}</Field>}
          <div className="wide row"><PortraitButtons what="picture" image={n.portrait ?? ''} crop={n.crop} onSave={save} /><DeleteButton what="item" onDelete={() => { remove('notes', n.id); go('items') }} /></div>
        </div>
      ) : (
        <>
          {n.body ? <Markdown text={n.body} /> : <p className="hint">No description yet.</p>}
          {details.length > 0 && <dl className="facts">{details.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
          {roll && <p className="row"><button type="button" className="roll" aria-label={`Roll ${n.title}`} onClick={() => rollFor(me.name, n.title, roll, false, n.visibility === 'dm')}>{i.roll}</button></p>}
          {secret && <section className="secret"><DmTag /><Markdown text={secret} /></section>}
          <LinkedFrom page={`item-${n.id}`} />
        </>
      )}
      <Give n={n} />
    </div>
  )
}

function Give({ n }: { n: Note }) {
  const heroes = visible('characters').filter((c) => editable('characters', c)).sort((a, b) => a.name.localeCompare(b.name))
  const [to, setTo] = useState('')
  const [qty, setQty] = useState('1')
  const [done, setDone] = useState<{ id: string; text: string } | null>(null)
  const hero = heroes.find((c) => c.id === to) ?? heroes[0]
  if (!hero) return null
  const count = Math.max(1, Math.min(999, Math.floor(Number(qty) || 1)))
  return (
    <section className="give" aria-label="Add to a character sheet">
      <h2>Add to a character sheet</h2>
      <form className="row" onSubmit={(e) => { e.preventDefault(); update('characters', hero.id, giveItem(hero, n, count)); setDone({ id: hero.id, text: `Added ${count > 1 ? `${count} ` : ''}to ${hero.name}.` }) }}>
        <select id="give-to" aria-label="Character" value={hero.id} onChange={(e) => { setTo(e.target.value); setDone(null) }}>{heroes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <input id="give-qty" type="number" min={1} max={999} aria-label="How many" value={qty} onChange={(e) => setQty(e.target.value)} />
        <button className="btn primary">Add</button>
      </form>
      <p role="status">{done && <>{done.text} <a href={`#character-${done.id}`}>Open sheet</a></>}</p>
      {n.visibility === 'dm' && <p className="hint">This item is hidden, so its player sees only the name, weight and dice on the sheet until you share it.</p>}
    </section>
  )
}
