import { useState, type ReactNode } from 'react'
import { ModeSwitch } from '../components/DiceTray'
import { Icon } from '../components/Icon'
import { LinkedFrom, TitleInput } from '../components/Links'
import { PortraitButtons } from '../components/Portrait'
import { Avatar, DeleteButton, Field, IconButton, Markdown, NumberInput, TextInput } from '../components/ui'
import { damageExpr } from '../lib/ddb'
import { d20, signed } from '../lib/dice'
import { giveItem } from '../lib/items'
import { rollFor } from '../lib/roller'
import { ABILITIES, abilityMod, applyDamage, applyHealing, hitDiceTotal, initiative, longRest, newId, passive, profBonus, saveBonus, SKILLS, skillBonus, spellAttack, spellDC } from '../lib/rules'
import { go } from '../lib/router'
import { editable, remove, update, useStore, visible } from '../lib/store'
import type { Ability, Character, Item, Prof } from '../lib/types'

type Save = (patch: Partial<Character>) => void
interface Part { c: Character; save: Save; edit: boolean; can: boolean }
const TABS = ['Actions', 'Spells', 'Inventory', 'Features', 'Story'] as const
const PROF_NAMES: Record<string, string> = { '0': 'Not proficient', '0.5': 'Half proficiency', '1': 'Proficient', '2': 'Expertise' }

export function Sheet({ c }: { c: Character }) {
  const { me } = useStore()
  const can = editable('characters', c)
  const [editing, setEdit] = useState(false)
  const edit = editing && can
  const [tab, setTab] = useState<(typeof TABS)[number]>('Actions')
  const save: Save = (patch) => update('characters', c.id, patch)
  const part = { c, save, edit, can }
  const players = visible('users')

  return (
    <div className="page sheet">
      <header className="sheet-head">
        <Avatar name={c.name} color={c.color} image={c.portrait} crop={c.crop} size={92} />
        <div className="who">
          <h1>{c.name}</h1>
          <p>{[`Level ${c.level}`, c.species, c.className].filter(Boolean).join(' ')}{c.background && `, ${c.background}`}{c.alignment && `, ${c.alignment}`}</p>
        </div>
        <div className="row">
          {can && <button type="button" className="btn" aria-pressed={c.inspiration} onClick={() => save({ inspiration: !c.inspiration })}><Icon name="quest" size={18} /> {c.inspiration ? 'Inspired' : 'No inspiration'}</button>}
          {can && <button type="button" className="btn" onClick={() => save(longRest(c))}>Long rest</button>}
          {can && <button type="button" className={`btn ${edit ? 'primary' : ''}`} onClick={() => setEdit(!edit)}>{edit ? 'Done' : <><Icon name="edit" size={18} /> Edit</>}</button>}
        </div>
      </header>

      {edit && (
        <section className="card form cols">
          <Field label="Name">{(f) => <TitleInput id={f} page={`character-${c.id}`} value={c.name} onSave={(name) => save({ name: name.trim() || 'Unnamed' })} />}</Field>
          <Field label="Species">{(f) => <TextInput id={f} value={c.species} onSave={(species) => save({ species })} />}</Field>
          <Field label="Class">{(f) => <TextInput id={f} value={c.className} onSave={(className) => save({ className })} />}</Field>
          <Field label="Level">{(f) => <NumberInput id={f} min={1} max={20} value={c.level} onSave={(level) => save({ level })} />}</Field>
          <Field label="Background">{(f) => <TextInput id={f} value={c.background} onSave={(background) => save({ background })} />}</Field>
          <Field label="Alignment">{(f) => <TextInput id={f} value={c.alignment} onSave={(alignment) => save({ alignment })} />}</Field>
          <Field label="Speed">{(f) => <TextInput id={f} value={c.speed} onSave={(speed) => save({ speed })} />}</Field>
          <Field label="Hit dice">{(f) => <TextInput id={f} value={c.hitDice} onSave={(hitDice) => save({ hitDice })} />}</Field>
          <Field label="Extra initiative">{(f) => <NumberInput id={f} value={c.initMisc} onSave={(initMisc) => save({ initMisc })} />}</Field>
          <Field label="Spellcasting ability">{(f) => <select id={f} value={c.spellAbility} onChange={(e) => save({ spellAbility: e.target.value as Ability | '' })}><option value="">None</option>{ABILITIES.map((a) => <option key={a.key} value={a.key}>{a.name}</option>)}</select>}</Field>
          <Field label="Token color">{(f) => <input id={f} type="color" value={c.color} onChange={(e) => save({ color: e.target.value })} />}</Field>
          {me.role === 'dm' && <Field label="Played by">{(f) => <select id={f} value={c.ownerId} onChange={(e) => save({ ownerId: e.target.value })}>{players.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>}</Field>}
          <div className="wide row"><PortraitButtons image={c.portrait} crop={c.crop} onSave={save} /><DeleteButton what="character" onDelete={() => { remove('characters', c.id); go('characters') }} /></div>
        </section>
      )}

      <div className="vitals">
        <Stat label="Armor class">{edit ? <NumberInput label="Armor class" value={c.ac} onSave={(ac) => save({ ac })} /> : <b>{c.ac}</b>}</Stat>
        <Stat label="Initiative"><Roll c={c} label="Initiative" bonus={initiative(c)} can={can} /></Stat>
        <Stat label="Proficiency"><b>{signed(profBonus(c))}</b></Stat>
        <Stat label="Speed"><b className="long">{c.speed}</b></Stat>
        <HitPoints {...part} />
      </div>
      {can && <div className="mode-row"><span className="label">Next d20</span><ModeSwitch /></div>}

      <div className="sheet-grid">
        <section className="abilities" aria-label="Ability scores">
          {ABILITIES.map(({ key, name }) => (
            <div key={key} className="ability">
              <h3>{name}</h3>
              <Roll c={c} label={`${name} check`} bonus={abilityMod(c, key)} can={can} big />
              {edit ? <NumberInput label={`${name} score`} min={1} max={30} value={c.abilities[key]} onSave={(v) => save({ abilities: { ...c.abilities, [key]: v } })} /> : <span className="score">{c.abilities[key]}</span>}
              <div className="save-row">
                {edit && <input type="checkbox" aria-label={`Proficient in ${name} saves`} checked={c.saves[key]} onChange={(e) => save({ saves: { ...c.saves, [key]: e.target.checked } })} />}
                {!edit && <Dot p={c.saves[key] ? 1 : 0} />} Save <Roll c={c} label={`${name} save`} bonus={saveBonus(c, key)} can={can} />
              </div>
            </div>
          ))}
        </section>
        <section className="card skills">
          <h2>Skills</h2>
          <ul>
            {Object.entries(SKILLS).map(([skill, ability]) => (
              <li key={skill} className={edit ? 'editing' : ''}>
                {edit ? (
                  <select aria-label={`${skill} proficiency`} value={String(c.skills[skill] ?? 0)} onChange={(e) => save({ skills: { ...c.skills, [skill]: Number(e.target.value) as Prof } })}>
                    {Object.entries(PROF_NAMES).map(([v, n]) => <option key={v} value={v}>{n}</option>)}
                  </select>
                ) : <Dot p={c.skills[skill] ?? 0} />}
                <span>{skill}</span>
                {!edit && <small>{ability}</small>}
                {edit && <NumberInput label={`${skill} extra bonus`} value={c.misc[skill] ?? 0} onSave={(v) => save({ misc: { ...c.misc, [skill]: v } })} />}
                <Roll c={c} label={skill} bonus={skillBonus(c, skill)} can={can} />
              </li>
            ))}
          </ul>
          <dl className="passives">
            {['Perception', 'Investigation', 'Insight'].map((s) => <div key={s}><dt>Passive {s.toLowerCase()}</dt><dd>{passive(c, s)}</dd></div>)}
          </dl>
        </section>
        <section className="card main-tabs">
          <div className="tabs" role="tablist" aria-label="Character details">
            {TABS.map((t) => <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>{t}</button>)}
          </div>
          <div role="tabpanel" aria-label={tab}>
            {tab === 'Actions' && <Actions {...part} />}
            {tab === 'Spells' && <Spells {...part} />}
            {tab === 'Inventory' && <Inventory {...part} />}
            {tab === 'Features' && <Features {...part} />}
            {tab === 'Story' && (edit ? <TextInput label="Story" multiline rows={18} value={c.story} onSave={(story) => save({ story })} /> : c.story ? <Markdown text={c.story} /> : <p className="hint">Personality, bonds and backstory go here.</p>)}
          </div>
        </section>
      </div>
      {!edit && <LinkedFrom page={`character-${c.id}`} />}
    </div>
  )
}

const Stat = ({ label, children }: { label: string; children: ReactNode }) => <div className="stat">{children}<span>{label}</span></div>
const Dot = ({ p }: { p: Prof }) => <i className={`dot p${String(p).replace('.', '')}`} title={PROF_NAMES[String(p)]} />

function Roll({ c, label, bonus, can, big }: { c: Character; label: string; bonus: number; can: boolean; big?: boolean }) {
  if (!can) return <b className={big ? 'big' : ''}>{signed(bonus)}</b>
  return (
    <button type="button" className={`roll ${big ? 'big' : ''}`} aria-label={`Roll ${label}, ${signed(bonus)}`} onClick={() => rollFor(c.name, label, d20(bonus))}>
      {signed(bonus)}
    </button>
  )
}

function HitPoints({ c, save, edit, can }: Part) {
  const [amount, setAmount] = useState('')
  const n = Math.max(0, Math.floor(Number(amount) || 0))
  const apply = (patch: Partial<Character>) => { save(patch); setAmount('') }
  const left = Math.max(0, hitDiceTotal(c) - c.hitDiceUsed)
  const spendHitDie = () => {
    const die = c.hitDice.match(/d(\d+)/i)?.[1] ?? '8'
    const healed = rollFor(c.name, 'Hit die', `1d${die}${signed(abilityMod(c, 'con')).replace('−', '-')}`)
    if (healed !== null) save({ ...applyHealing(c, Math.max(0, healed)), hitDiceUsed: c.hitDiceUsed + 1 })
  }
  const deathSave = () => {
    const v = rollFor(c.name, 'Death save', '1d20')
    if (v === null) return
    if (v === 20) save(applyHealing(c, 1))
    else if (v >= 10) save({ deathSuccess: Math.min(3, c.deathSuccess + 1) })
    else save({ deathFail: Math.min(3, c.deathFail + (v === 1 ? 2 : 1)) })
  }
  return (
    <div className="hp">
      <div className="hp-top">
        <b>{c.hp}</b> <span>/ {edit ? <NumberInput label="Hit point maximum" min={1} value={c.maxHp} onSave={(maxHp) => save({ maxHp, hp: Math.min(c.hp, maxHp) })} /> : c.maxHp} hit points</span>
        {(c.tempHp > 0 || edit) && <span className="temp">{edit ? <>Temporary <NumberInput label="Temporary hit points" min={0} value={c.tempHp} onSave={(tempHp) => save({ tempHp })} /></> : `+${c.tempHp} temporary`}</span>}
      </div>
      <div className="bar"><i style={{ width: `${Math.min(100, (100 * c.hp) / Math.max(1, c.maxHp))}%` }} /></div>
      {can && (
        <div className="row">
          <input type="number" min={0} inputMode="numeric" id="hp-amount" aria-label="Amount of damage or healing" placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <button type="button" className="btn small" disabled={!n} onClick={() => apply(applyDamage(c, n))}>Damage</button>
          <button type="button" className="btn small" disabled={!n} onClick={() => apply(applyHealing(c, n))}>Heal</button>
          <button type="button" className="btn small" disabled={!left || c.hp >= c.maxHp} onClick={spendHitDie}>Hit die ({left} left)</button>
        </div>
      )}
      {c.hp === 0 && (
        <div className="row death">
          <Pips label="Successes" n={c.deathSuccess} max={3} onSet={can ? (deathSuccess) => save({ deathSuccess }) : undefined} />
          <Pips label="Failures" n={c.deathFail} max={3} onSet={can ? (deathFail) => save({ deathFail }) : undefined} />
          {can && <button type="button" className="btn small accent" disabled={c.deathSuccess >= 3 || c.deathFail >= 3} onClick={deathSave}>Roll death save</button>}
        </div>
      )}
    </div>
  )
}

function Pips({ label, n, max, onSet }: { label: string; n: number; max: number; onSet?: (n: number) => void }) {
  return (
    <span className="pips">
      {label}
      {Array.from({ length: max }, (_, i) => (
        <button key={i} type="button" disabled={!onSet} className={i < n ? 'on' : ''} aria-label={`${label}: ${i + 1}`} aria-pressed={i < n} onClick={() => onSet?.(i + 1 === n ? i : i + 1)} />
      ))}
    </span>
  )
}

/** Shared editing of the lists on a sheet. */
function useList<K extends 'attacks' | 'spells' | 'items' | 'features'>({ c, save }: Part, key: K) {
  type T = Character[K][number]
  const list = c[key] as T[]
  const set = (next: T[]) => save({ [key]: next } as Partial<Character>)
  return {
    add: (item: Omit<T, 'id'>) => set([...list, { ...item, id: newId() } as T]),
    change: (id: string, patch: Partial<T>) => set(list.map((x) => (x.id === id ? { ...x, ...patch } : x))),
    drop: (id: string) => set(list.filter((x) => x.id !== id)),
  }
}

function Actions(p: Part) {
  const { c, edit, can } = p
  const l = useList(p, 'attacks')
  return (
    <>
      <ul className="rows">
        {c.attacks.map((a) => {
          const dice = damageExpr(a.damage)
          return edit ? (
            <li key={a.id} className="edit-row">
              <TextInput label="Attack name" value={a.name} onSave={(name) => l.change(a.id, { name })} />
              <NumberInput label="Attack bonus" value={a.bonus} onSave={(bonus) => l.change(a.id, { bonus })} />
              <TextInput label="Damage" placeholder="1d8+3 slashing" value={a.damage} onSave={(damage) => l.change(a.id, { damage })} />
              <TextInput label="Notes" placeholder="Notes" value={a.notes} onSave={(notes) => l.change(a.id, { notes })} />
              <IconButton icon="trash" label={`Remove ${a.name}`} onClick={() => l.drop(a.id)} />
            </li>
          ) : (
            <li key={a.id}>
              <div><strong>{a.name}</strong><small>{a.notes}</small></div>
              <span className="row">
                {a.bonus !== 0 && <Roll c={c} label={`${a.name} attack`} bonus={a.bonus} can={can} />}
                {dice && can ? (
                  <>
                    <button type="button" className="roll" aria-label={`Roll ${a.name} damage`} onClick={() => rollFor(c.name, `${a.name} damage`, dice)}>{a.damage}</button>
                    <button type="button" className="roll crit" aria-label={`Roll ${a.name} critical damage`} onClick={() => rollFor(c.name, `${a.name} damage`, dice, true)}>Crit</button>
                  </>
                ) : <span>{a.damage}</span>}
              </span>
            </li>
          )
        })}
      </ul>
      {!c.attacks.length && !edit && <p className="hint">No attacks yet. Use Edit to add one.</p>}
      {edit && <button type="button" className="btn small" onClick={() => l.add({ name: 'New attack', bonus: abilityMod(c, 'str') + profBonus(c), damage: '1d6', notes: '' })}><Icon name="plus" size={16} /> Attack</button>}
    </>
  )
}

function Spells(p: Part) {
  const { c, save, edit, can } = p
  const l = useList(p, 'spells')
  const levels = [...Array(10).keys()].filter((n) => edit || c.spells.some((s) => s.level === n) || (n > 0 && c.slots[n - 1].max > 0))
  const slot = (i: number, patch: Partial<Character['slots'][number]>) => save({ slots: c.slots.map((s, j) => (j === i ? { ...s, ...patch } : s)) })
  return (
    <>
      {c.spellAbility && <p className="spell-stats">Save DC <b>{spellDC(c)}</b> Spell attack <Roll c={c} label="Spell attack" bonus={spellAttack(c)} can={can} /></p>}
      {levels.map((n) => {
        const s = n ? c.slots[n - 1] : null
        return (
          <section key={n} className="spell-level">
            <h3>
              {n ? `Level ${n}` : 'Cantrips'}
              {s && edit && <label className="inline">Slots <NumberInput label={`Level ${n} slots`} min={0} max={9} value={s.max} onSave={(max) => slot(n - 1, { max, used: Math.min(s.used, max) })} /></label>}
              {s && !edit && s.max > 0 && <Pips label={`${s.max - s.used} of ${s.max} slots left`} n={s.max - s.used} max={s.max} onSet={can ? (left) => slot(n - 1, { used: s.max - left }) : undefined} />}
              {edit && <button type="button" className="btn small" onClick={() => l.add({ name: 'New spell', level: n, prepared: true, notes: '' })}><Icon name="plus" size={16} /> Spell</button>}
            </h3>
            <ul className="rows">
              {c.spells.filter((x) => x.level === n).map((x) =>
                edit ? (
                  <li key={x.id} className="edit-row">
                    <TextInput label="Spell name" value={x.name} onSave={(name) => l.change(x.id, { name })} />
                    <TextInput label="Notes" placeholder="Notes" value={x.notes} onSave={(notes) => l.change(x.id, { notes })} />
                    <label className="check"><input type="checkbox" checked={x.prepared} onChange={(e) => l.change(x.id, { prepared: e.target.checked })} /> Prepared</label>
                    <IconButton icon="trash" label={`Remove ${x.name}`} onClick={() => l.drop(x.id)} />
                  </li>
                ) : (
                  <li key={x.id} className={x.prepared ? '' : 'faded'}>
                    <div><strong>{x.name}</strong><small>{x.notes}{!x.prepared && ' (not prepared)'}</small></div>
                    {can && damageExpr(x.notes) && <button type="button" className="roll" aria-label={`Roll ${x.name}`} onClick={() => rollFor(c.name, x.name, damageExpr(x.notes))}>{damageExpr(x.notes)}</button>}
                  </li>
                ),
              )}
            </ul>
          </section>
        )
      })}
      {!levels.length && <p className="hint">No spells. Use Edit to add slots and spells.</p>}
    </>
  )
}

function Inventory(p: Part) {
  const { c, save, edit, can } = p
  const l = useList(p, 'items')
  const pages = visible('notes').filter((n) => n.kind === 'item').sort((a, b) => a.title.localeCompare(b.title))
  const spend = (i: Item) => {
    const dice = damageExpr(i.roll ?? '')
    if (dice) rollFor(c.name, i.name, dice)
    if (i.usedUp) l.change(i.id, { qty: Math.max(0, i.qty - 1) })
  }
  return (
    <>
      <div className="coins">
        {(['pp', 'gp', 'ep', 'sp', 'cp'] as const).map((k) => (
          <label key={k}>{edit ? <NumberInput min={0} value={c.coins[k]} onSave={(v) => save({ coins: { ...c.coins, [k]: v } })} /> : <b>{c.coins[k]}</b>} {k}</label>
        ))}
      </div>
      <ul className="rows">
        {c.items.map((i) =>
          edit ? (
            <li key={i.id} className="edit-row">
              <TextInput label="Item" value={i.name} onSave={(name) => l.change(i.id, { name })} />
              <NumberInput label="Quantity" min={0} value={i.qty} onSave={(qty) => l.change(i.id, { qty })} />
              <TextInput label="Weight" placeholder="Weight" value={i.weight} onSave={(weight) => l.change(i.id, { weight })} />
              <IconButton icon="trash" label={`Remove ${i.name}`} onClick={() => l.drop(i.id)} />
            </li>
          ) : (
            <li key={i.id} className={i.qty ? '' : 'faded'}>
              <div><strong>{pages.some((n) => n.id === i.from) ? <a href={`#item-${i.from}`}>{i.name}</a> : i.name}</strong><small>{i.weight}</small></div>
              <span className="row">
                {can && (i.usedUp || damageExpr(i.roll ?? '')) && <button type="button" className="roll" disabled={!i.qty} aria-label={`Use ${i.name}`} onClick={() => spend(i)}>{i.usedUp ? 'Use' : 'Roll'}{i.roll && ` ${i.roll}`}</button>}
                <span>× {i.qty}</span>
              </span>
            </li>
          ),
        )}
      </ul>
      {!c.items.length && !edit && <p className="hint">Nothing carried yet.</p>}
      {can && pages.length > 0 && (
        <select id="add-item" aria-label="Add an item from the Items page" value="" onChange={(e) => { const n = pages.find((x) => x.id === e.target.value); if (n) save(giveItem(c, n)) }}>
          <option value="">Add from Items…</option>
          {pages.map((n) => <option key={n.id} value={n.id}>{n.title}</option>)}
        </select>
      )}
      {edit && <button type="button" className="btn small" onClick={() => l.add({ name: 'New item', qty: 1, weight: '' })}><Icon name="plus" size={16} /> Item</button>}
    </>
  )
}

function Features(p: Part) {
  const { c, save, edit } = p
  const l = useList(p, 'features')
  return (
    <>
      {c.features.map((f) =>
        edit ? (
          <div key={f.id} className="edit-feature">
            <TextInput label="Feature name" value={f.name} onSave={(name) => l.change(f.id, { name })} />
            <IconButton icon="trash" label={`Remove ${f.name}`} onClick={() => l.drop(f.id)} />
            <TextInput label="Description" multiline plain rows={3} value={f.text} onSave={(text) => l.change(f.id, { text })} />
          </div>
        ) : (
          <details key={f.id} open={c.features.length < 5}><summary>{f.name}</summary><p className="pre">{f.text}</p></details>
        ),
      )}
      {edit && <button type="button" className="btn small" onClick={() => l.add({ name: 'New feature', text: '' })}><Icon name="plus" size={16} /> Feature</button>}
      <h3>Proficiencies and languages</h3>
      {edit ? <TextInput label="Proficiencies and languages" multiline plain value={c.proficiencies} onSave={(proficiencies) => save({ proficiencies })} /> : <p className="pre">{c.proficiencies || 'None listed.'}</p>}
    </>
  )
}
