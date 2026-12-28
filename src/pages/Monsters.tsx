import { useState } from 'react'
import { Icon } from '../components/Icon'
import { ImportMonsters } from '../components/ImportMonsters'
import { LinkedFrom, TitleInput } from '../components/Links'
import { PortraitButtons } from '../components/Portrait'
import { StatBlock } from '../components/StatBlock'
import { Avatar, DeleteButton, DmTag, Empty, Field, IconButton, Markdown, NumberInput, TextInput, VisibilityToggle } from '../components/ui'
import { blankAction, blankStats, GROUPS, monsterInitiative, monsterLine, rating, RATINGS, SIZES } from '../lib/monsters'
import { ABILITIES, newId } from '../lib/rules'
import { isOfficial, SRD_CREDIT, useOfficial, type OfficialMonster } from '../lib/srd'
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
  const [level, setLevel] = useState('')
  const official = useOfficial(dm)
  /** The monster made a moment ago opens ready to fill in. */
  const [fresh, setFresh] = useState('')
  const [importing, setImporting] = useState(false)
  const all = visible('notes').filter((n) => n.kind === 'monster')
  /** Opens a new monster, and clears the filters so it isn't hidden from the list afterwards. */
  const show = (nid: string) => {
    setSearch('')
    setLevel('')
    setFresh(nid)
    go('monster', nid)
  }
  const copyOfficial = (m: OfficialMonster) => {
    const nid = newId()
    put('notes', { id: nid, by: me.id, updated: 0, visibility: 'dm', kind: 'monster', title: m.title, number: 0, date: '', body: '' })
    putSecret(nid, { stats: m.stats })
    show(nid)
  }
  const create = (from?: Note) => {
    const nid = newId()
    const { id: _, ...copy } = from ?? { id: '' }
    put('notes', { body: '', ...copy, id: nid, by: me.id, updated: 0, visibility: 'dm', kind: 'monster', title: from ? `${from.title} copy` : 'New monster', number: 0, date: '' })
    const secret = from && get('secrets', from.id)
    putSecret(nid, { stats: secret?.stats ?? blankStats(), ...(secret?.body && { body: secret.body }) })
    show(nid)
  }
  if (isOfficial(id) && dm) {
    const m = official.list.find((x) => x.id === id)
    if (m) return <Official key={id} m={m} onCopy={() => copyOfficial(m)} />
    if (!official.list.length) return <div className="page"><p className="hint">{official.failed ? "The official monsters couldn't be loaded. Check your connection and refresh the page." : 'Loading…'}</p></div>
  }
  if (id) {
    const monster = all.find((n) => n.id === id)
    return monster ? <Monster key={monster.id} n={monster} startEditing={fresh === monster.id} onCopy={() => create(monster)} /> : <div className="page"><Empty title="This monster isn't available"><p>It may have been deleted, or it isn't shared with you.</p><a className="btn" href="#monsters">All monsters</a></Empty></div>
  }
  const q = search.trim().toLowerCase()
  const line = (n: Note) => { const s = dm && statsOf(n.id); return s ? monsterLine(s) : '' }
  const found = all
    .filter((n) => (!level || statsOf(n.id)?.cr === level) && (!q || `${n.title} ${line(n)} ${n.body}`.toLowerCase().includes(q)))
    .sort((a, b) => (sort === 'cr' ? rating(statsOf(a.id)?.cr ?? '0') - rating(statsOf(b.id)?.cr ?? '0') : 0) || a.title.localeCompare(b.title))
  const others = official.list
    .filter((m) => (!level || m.stats.cr === level) && (!q || `${m.title} ${monsterLine(m.stats)}`.toLowerCase().includes(q)))
    .sort((a, b) => (sort === 'cr' ? rating(a.stats.cr) - rating(b.stats.cr) : 0) || a.title.localeCompare(b.title))
  return (
    <div className="page">
      <header className="page-head">
        <h1>Monsters</h1>
        {dm && <button type="button" className="btn" onClick={() => setImporting(true)}><Icon name="upload" size={18} /> Import</button>}
        {dm && <button type="button" className="btn primary" onClick={() => create()}><Icon name="plus" size={18} /> New monster</button>}
      </header>
      {importing && <ImportMonsters existing={all.map((n) => n.title)} onClose={() => setImporting(false)} onDone={() => { setImporting(false); setSearch(''); setLevel('') }} />}
      {(all.length > 0 || dm) && (
        <div className="filters">
          <input type="search" id="monster-search" placeholder="Search by name or type" aria-label="Search monsters" value={search} onChange={(e) => setSearch(e.target.value)} />
          {dm && <select id="monster-cr" aria-label="Challenge" value={level} onChange={(e) => setLevel(e.target.value)}><option value="">Any challenge</option>{RATINGS.map((x) => <option key={x} value={x}>Challenge {x}</option>)}</select>}
          {dm && <select id="monster-sort" aria-label="Order" value={sort} onChange={(e) => setSort(e.target.value as 'name' | 'cr')}><option value="name">By name</option><option value="cr">By challenge</option></select>}
        </div>
      )}
      {dm && all.length > 0 && <h2 className="group">Your monsters</h2>}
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
      {!all.length && <Empty title="No monsters yet"><p>{dm ? 'Build your own, or open an official one below and copy it to change it. Players never see the numbers.' : 'Your DM has not shared any monsters yet.'}</p></Empty>}
      {all.length > 0 && !found.length && <p className="hint">{dm ? 'None of yours match.' : 'Nothing matches.'}</p>}
      {dm && (
        <>
          <h2 className="group">Official monsters{official.list.length > 0 && ` (${others.length})`}</h2>
          {!official.list.length && <p className="hint">{official.failed ? "They couldn't be loaded. Check your connection and refresh the page." : 'Loading…'}</p>}
          <ul className="roster small">
            {others.map((m) => (
              <li key={m.id}><a href={`#monster-${m.id}`}><div><h2>{m.title}</h2><p>{monsterLine(m.stats)}</p><p className="tags"><span className="tag">Challenge {m.stats.cr}</span></p></div></a></li>
            ))}
          </ul>
          {official.list.length > 0 && !others.length && <p className="hint">No official monster matches.</p>}
          <p className="hint credit">{SRD_CREDIT}</p>
        </>
      )}
    </div>
  )
}

function Official({ m, onCopy }: { m: OfficialMonster; onCopy: () => void }) {
  return (
    <div className="page npc">
      <a className="back" href="#monsters"><Icon name="back" size={18} /> All monsters</a>
      <header className="sheet-head">
        <Avatar name={m.title} color={COLOR} image="" size={92} />
        <div className="who"><h1>{m.title}</h1><p className="meta">Official monster, shown only to you</p></div>
        <button type="button" className="btn" onClick={onCopy}><Icon name="edit" size={18} /> Copy and edit</button>
      </header>
      <StatBlock name={m.title} stats={m.stats} hidden />
      <LinkedFrom page={`monster-${m.id}`} />
      <p className="hint credit">{SRD_CREDIT}</p>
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
          <Field label="Name" wide>{(f) => <TitleInput id={f} page={`monster-${n.id}`} value={n.title} onSave={(title) => save({ title: title.trim() || 'Unnamed' })} />}</Field>
          {stats && <StatsForm id={n.id} s={stats} />}
          {dm && <div className="field wide"><span className="label">Who can see this monster</span><VisibilityToggle value={n.visibility} onChange={(visibility) => save({ visibility })} /><p className="hint">Players see the name, picture and description, never the stat block.</p></div>}
          <Field label="What the party knows" wide>{(f) => <TextInput id={f} multiline rows={5} value={n.body} placeholder="Looks, rumors, tracks. Type [[ to link to another page." onSave={(body) => save({ body })} />}</Field>
          {dm && <Field label="DM notes, never shown to players" wide>{(f) => <TextInput id={f} multiline rows={4} value={secret} placeholder="Tactics, treasure, weaknesses" onSave={(body) => putSecret(n.id, { body })} />}</Field>}
          <div className="wide row"><PortraitButtons image={n.portrait ?? ''} crop={n.crop} onSave={save} /><DeleteButton what="monster" onDelete={() => { remove('notes', n.id); go('monsters') }} /></div>
        </div>
      ) : (
        <>
          {n.body && <Markdown text={n.body} />}
          {stats && <StatBlock name={n.title} stats={stats} hidden={n.visibility === 'dm'} />}
          {secret && <section className="secret"><DmTag /><Markdown text={secret} /></section>}
          <LinkedFrom page={`monster-${n.id}`} />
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
  const text = (label: string, key: 'type' | 'alignment' | 'hpDice' | 'speed' | 'skills' | 'defenses' | 'senses' | 'languages' | 'gear', placeholder: string, wide = false) => (
    <Field label={label} wide={wide}>{(f) => <TextInput id={f} value={s[key] ?? ''} placeholder={placeholder} onSave={(v) => save({ [key]: v })} />}</Field>
  )
  return (
    <>
      <Field label="Size">{(f) => <select id={f} value={s.size} onChange={(e) => save({ size: e.target.value as MonsterStats['size'], orSize: '' })}>{Object.keys(SIZES).map((x) => <option key={x}>{x}</option>)}</select>}</Field>
      <Field label="Challenge rating">{(f) => <select id={f} value={s.cr} onChange={(e) => save({ cr: e.target.value })}>{RATINGS.map((x) => <option key={x}>{x}</option>)}</select>}</Field>
      {text('Type', 'type', 'undead')}
      {text('Alignment', 'alignment', 'neutral evil')}
      <Field label="Armor class">{(f) => <NumberInput id={f} min={0} value={s.ac} onSave={(ac) => save({ ac })} />}</Field>
      <Field label="Initiative bonus">{(f) => <NumberInput id={f} value={monsterInitiative(s)} onSave={(init) => save({ init })} />}</Field>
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
      {text('Gear', 'gear', 'Longsword, Shield', true)}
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
