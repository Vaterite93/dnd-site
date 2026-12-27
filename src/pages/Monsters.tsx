import { useState } from 'react'
import { Icon } from '../components/Icon'
import { PortraitButtons } from '../components/Portrait'
import { StatBlock } from '../components/StatBlock'
import { Avatar, DeleteButton, DmTag, Empty, Field, IconButton, Markdown, NumberInput, TextInput, VisibilityToggle } from '../components/ui'
import { blankAction, blankStats, GROUPS, monsterLine, rating, RATINGS, SIZES } from '../lib/monsters'
import { ABILITIES, newId } from '../lib/rules'
import { go } from '../lib/router'
import { editable, get, put, putSecret, remove, update, useStore, visible } from '../lib/store'
import type { MonsterAction, MonsterStats, Note } from '../lib/types'

const COLOR = '#7a2d1c'
const initials = (n: Note) => n.title.replace(/^the /i, '')
/** Stat blocks are stored with the DM's secrets, so players never receive them. */
const statsOf = (id: string) => get('secrets', id)?.stats

export function Monsters({ id }: { id: string }) {
  const { me } = useStore()
  const dm = me.role === 'dm'
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<'name' | 'cr'>('name')
  /** The monster made a moment ago opens ready to fill in. */
  const [fresh, setFresh] = useState('')
  const all = visible('notes').filter((n) => n.kind === 'monster')
  const create = (from?: Note) => {
    const nid = newId()
    const { id: _, ...copy } = from ?? { id: '' }
    put('notes', { body: '', ...copy, id: nid, by: me.id, updated: 0, visibility: 'dm', kind: 'monster', title: from ? `${from.title} copy` : 'New monster', number: 0, date: '' })
    const secret = from && get('secrets', from.id)
    putSecret(nid, { stats: secret?.stats ?? blankStats(), ...(secret?.body && { body: secret.body }) })
    setFresh(nid)
    go('monster', nid)
  }
  if (id) {
    const monster = all.find((n) => n.id === id)
    return monster ? <Monster key={monster.id} n={monster} startEditing={fresh === monster.id} onCopy={() => create(monster)} /> : <div className="page"><Empty title="This monster isn't available"><p>It may have been deleted, or it isn't shared with you.</p><a className="btn" href="#monsters">All monsters</a></Empty></div>
  }
  const q = search.trim().toLowerCase()
  const line = (n: Note) => { const s = dm && statsOf(n.id); return s ? monsterLine(s) : '' }
  const found = all
    .filter((n) => !q || `${n.title} ${line(n)} ${n.body}`.toLowerCase().includes(q))
    .sort((a, b) => (sort === 'cr' ? rating(statsOf(a.id)?.cr ?? '0') - rating(statsOf(b.id)?.cr ?? '0') : 0) || a.title.localeCompare(b.title))
  return (
    <div className="page">
      <header className="page-head">
        <h1>Monsters</h1>
        {dm && <button type="button" className="btn primary" onClick={() => create()}><Icon name="plus" size={18} /> New monster</button>}
      </header>
      {all.length > 0 && (
        <div className="filters">
          <input type="search" id="monster-search" placeholder="Search by name or type" aria-label="Search monsters" value={search} onChange={(e) => setSearch(e.target.value)} />
          {dm && <select id="monster-sort" aria-label="Order" value={sort} onChange={(e) => setSort(e.target.value as 'name' | 'cr')}><option value="name">By name</option><option value="cr">By challenge</option></select>}
        </div>
      )}
      <ul className="roster">
        {found.map((n) => (
          <li key={n.id}>
            <a href={`#monster-${n.id}`}>
              <Avatar name={initials(n)} color={COLOR} image={n.portrait ?? ''} crop={n.crop} size={72} />
              <div>
                <h2>{n.title}</h2>
                {line(n) && <p>{line(n)}</p>}
                <p className="tags">
                  {dm && statsOf(n.id) && <span className="tag">Challenge {statsOf(n.id)!.cr}</span>}
                  {n.visibility === 'dm' && <DmTag />}
                </p>
              </div>
            </a>
          </li>
        ))}
      </ul>
      {!all.length && <Empty title="No monsters yet"><p>{dm ? 'Build a stat block once, then add it to any battle map. Players never see the numbers.' : 'Your DM has not shared any monsters yet.'}</p></Empty>}
      {all.length > 0 && !found.length && <p className="hint">Nothing matches.</p>}
    </div>
  )
}

function Monster({ n, startEditing, onCopy }: { n: Note; startEditing: boolean; onCopy: () => void }) {
  const { me } = useStore()
  const dm = me.role === 'dm'
  const can = editable('notes', n)
  const [editing, setEditing] = useState(startEditing)
  const edit = editing && can
  const stats = dm ? { ...blankStats(), ...statsOf(n.id) } : undefined
  const secret = (dm && get('secrets', n.id)?.body) || ''
  const save = (patch: Partial<Note>) => update('notes', n.id, patch)
  return (
    <div className="page npc">
      <a className="back" href="#monsters"><Icon name="back" size={18} /> All monsters</a>
      <header className="sheet-head">
        <Avatar name={initials(n)} color={COLOR} image={n.portrait ?? ''} crop={n.crop} size={132} />
        <div className="who">
          <h1>{n.title}</h1>
          {n.visibility === 'dm' && <DmTag />}
        </div>
        {can && !edit && <button type="button" className="btn" onClick={onCopy}>Make a copy</button>}
        {can && <button type="button" className={`btn ${edit ? 'primary' : ''}`} onClick={() => setEditing(!edit)}>{edit ? 'Done' : <><Icon name="edit" size={18} /> Edit</>}</button>}
      </header>
      {edit ? (
        <div className="form">
          <Field label="Name" wide>{(f) => <TextInput id={f} value={n.title} onSave={(title) => save({ title: title.trim() || 'Unnamed' })} />}</Field>
          {stats && <StatsForm id={n.id} s={stats} />}
          {dm && <div className="field wide"><span className="label">Who can see this monster</span><VisibilityToggle value={n.visibility} onChange={(visibility) => save({ visibility })} /><p className="hint">Players see the name, picture and description, never the stat block.</p></div>}
          <Field label="What the party knows" wide>{(f) => <TextInput id={f} multiline rows={5} value={n.body} placeholder="Looks, rumors, tracks. [[Page title]] links to a note." onSave={(body) => save({ body })} />}</Field>
          {dm && <Field label="DM notes, never shown to players" wide>{(f) => <TextInput id={f} multiline rows={4} value={secret} placeholder="Tactics, treasure, weaknesses" onSave={(body) => putSecret(n.id, { body })} />}</Field>}
          <div className="wide row"><PortraitButtons image={n.portrait ?? ''} crop={n.crop} onSave={save} /><DeleteButton what="monster" onDelete={() => { remove('notes', n.id); go('monsters') }} /></div>
        </div>
      ) : (
        <>
          {n.body && <Markdown text={n.body} />}
          {stats && <StatBlock name={n.title} stats={stats} hidden={n.visibility === 'dm'} />}
          {secret && <section className="secret"><DmTag /><Markdown text={secret} /></section>}
          {!dm && !n.body && <p className="hint">Nothing known yet.</p>}
        </>
      )}
    </div>
  )
}

function StatsForm({ id, s }: { id: string; s: MonsterStats }) {
  // Read again at the moment of saving, so that two quick edits don't undo each other.
  const now = () => ({ ...blankStats(), ...statsOf(id) })
  const save = (patch: Partial<MonsterStats>) => putSecret(id, { stats: { ...now(), ...patch } })
  const change = (aid: string, patch: Partial<MonsterAction>) => save({ actions: now().actions.map((a) => (a.id === aid ? { ...a, ...patch } : a)) })
  const text = (label: string, key: 'type' | 'alignment' | 'hpDice' | 'speed' | 'skills' | 'defenses' | 'senses' | 'languages', placeholder: string, wide = false) => (
    <Field label={label} wide={wide}>{(f) => <TextInput id={f} value={s[key]} placeholder={placeholder} onSave={(v) => save({ [key]: v })} />}</Field>
  )
  return (
    <>
      <Field label="Size">{(f) => <select id={f} value={s.size} onChange={(e) => save({ size: e.target.value as MonsterStats['size'] })}>{Object.keys(SIZES).map((x) => <option key={x}>{x}</option>)}</select>}</Field>
      <Field label="Challenge rating">{(f) => <select id={f} value={s.cr} onChange={(e) => save({ cr: e.target.value })}>{RATINGS.map((x) => <option key={x}>{x}</option>)}</select>}</Field>
      {text('Type', 'type', 'undead')}
      {text('Alignment', 'alignment', 'neutral evil')}
      <Field label="Armor class">{(f) => <NumberInput id={f} min={0} value={s.ac} onSave={(ac) => save({ ac })} />}</Field>
      {text('Speed', 'speed', '30 ft., swim 40 ft.')}
      <Field label="Hit points">{(f) => <NumberInput id={f} min={1} value={s.hp} onSave={(hp) => save({ hp })} />}</Field>
      {text('Hit dice', 'hpDice', '4d8+4')}
      <fieldset className="wide score-grid">
        <legend>Ability scores</legend>
        {ABILITIES.map(({ key, name }) => (
          <div key={key} className="field">
            <label htmlFor={`score-${key}`}>{name}</label>
            <NumberInput id={`score-${key}`} min={1} max={30} value={s.abilities[key]} onSave={(v) => save({ abilities: { ...now().abilities, [key]: v } })} />
            <label className="check"><input type="checkbox" aria-label={`Proficient in ${name} saves`} checked={s.saves.includes(key)} onChange={(e) => save({ saves: e.target.checked ? [...now().saves, key] : now().saves.filter((x) => x !== key) })} /> Save</label>
          </div>
        ))}
      </fieldset>
      {text('Skills', 'skills', 'Perception +4, Stealth +6', true)}
      {text('Resistances and immunities', 'defenses', 'Resists cold. Immune to poison.', true)}
      {text('Senses', 'senses', 'Darkvision 60 ft.')}
      {text('Languages', 'languages', 'Common')}
      {(Object.keys(GROUPS) as MonsterAction['group'][]).map((g) => (
        <section key={g} className="wide deeds" aria-label={GROUPS[g]}>
          <div className="list-head"><h2>{GROUPS[g]}</h2><button type="button" className="btn small" aria-label={`Add to ${GROUPS[g].toLowerCase()}`} onClick={() => save({ actions: [...now().actions, blankAction(g)] })}><Icon name="plus" size={16} /> Add</button></div>
          {s.actions.filter((a) => a.group === g).map((a) => (
            <div key={a.id} className="deed-form">
              <TextInput label="Name" placeholder="Name" value={a.name} onSave={(name) => change(a.id, { name })} />
              <IconButton icon="trash" label={`Remove ${a.name || 'this'}`} onClick={() => save({ actions: now().actions.filter((x) => x.id !== a.id) })} />
              {g !== 'trait' && (
                <div className="hit">
                  <label>To hit <NumberInput label="To hit" value={a.hit} onSave={(hit) => change(a.id, { hit })} /></label>
                  <TextInput label="Damage" placeholder="Damage, like 1d8+3 slashing" value={a.damage} onSave={(damage) => change(a.id, { damage })} />
                </div>
              )}
              <TextInput label="Description" multiline rows={2} placeholder="What it does" value={a.text} onSave={(v) => change(a.id, { text: v })} />
            </div>
          ))}
        </section>
      ))}
    </>
  )
}
