import type { IconName } from '../components/Icon'
import { officialList } from './srd'
import { dataVersion, editable, get, me, update, putSecret, visible } from './store'
import type { Note } from './types'

/** Something a [[link]] can point to. */
export interface Target {
  /** Its address without the #, such as "npc-abc123". */
  ref: string
  title: string
  icon: IconName
  /** What it is, in words. */
  type: string
  hidden: boolean
}

const NOTES: Record<Note['kind'], [page: string, icon: IconName, type: string]> = {
  session: ['note', 'book', 'Session'], lore: ['note', 'book', 'Note'], npc: ['npc', 'mask', 'NPC'],
  monster: ['monster', 'claw', 'Monster'], item: ['item', 'flask', 'Item'],
}
export const noteRef = (n: Note) => `${NOTES[n.kind]?.[0] ?? 'note'}-${n.id}`

interface Index {
  key: string
  all: Target[]
  byTitle: Map<string, Target>
  byRef: Map<string, Target>
  from?: Map<string, Set<string>>
}
let index: Index | undefined

/** Everything the current person may open. Worked out once for each change to the data. */
function current(): Index {
  const official = me().role === 'dm' ? officialList() : []
  const key = `${dataVersion()}/${official.length}`
  if (index?.key === key) return index
  const target = (page: string, d: { id: string; visibility: string }, title: string, icon: IconName, type: string): Target => ({ ref: `${page}-${d.id}`, title, icon, type, hidden: d.visibility === 'dm' })
  // When names are shared, the first of these gets a link by name alone.
  const all = [
    ...visible('notes').map((n) => { const [page, icon, type] = NOTES[n.kind] ?? NOTES.lore; return target(page, n, n.title, icon, type) }),
    ...visible('characters').map((c) => target('character', c, c.name, 'people', 'Character')),
    ...visible('maps').map((m) => target('map', m, m.name, 'map', 'Map')),
    ...visible('battles').map((b) => target('battle', b, b.name, 'swords', 'Battle map')),
    ...visible('markers').map((m) => target('marker', m, m.title, m.icon, `Marker on ${get('maps', m.mapId)?.name ?? 'a map'}`)),
    ...official.map((m) => target('monster', { id: m.id, visibility: 'dm' }, m.title, 'claw', 'Official monster')),
  ]
  const byTitle = new Map<string, Target>()
  for (const t of all) {
    const title = t.title.trim().toLowerCase()
    if (!byTitle.has(title)) byTitle.set(title, t)
  }
  return (index = { key, all, byTitle, byRef: new Map(all.map((t) => [t.ref, t])) })
}

/** What the text before the | in a link points to: a title, or an address when several pages share the title. */
export function resolve(to: string): Target | undefined {
  const { byTitle, byRef } = current()
  return byTitle.get(to.trim().toLowerCase()) ?? byRef.get(to.trim())
}
export const targetOf = (ref: string) => current().byRef.get(ref)

/** The link to write for a page. */
export const linkTo = (t: Target) => (resolve(t.title)?.ref === t.ref && !/[[\]|]/.test(t.title) ? `[[${t.title}]]` : `[[${t.ref}|${t.title.replace(/[[\]|]/g, ' ').trim()}]]`)

export function suggest(query: string, not = ''): Target[] {
  const q = query.trim().toLowerCase()
  const rank = (t: Target) => (t.title.toLowerCase().startsWith(q) ? 0 : 1) + (t.type === 'Official monster' ? 2 : 0)
  return current().all.filter((t) => t.ref !== not && t.title.toLowerCase().includes(q)).sort((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title)).slice(0, 8)
}

const LINK = /(?<!!)\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g

/** Pages whose text, map marker or inventory points to this one. Only counts what the current person may read. */
export function linkedFrom(ref: string): Target[] {
  const now = current()
  if (!now.from) {
    const from = (now.from = new Map<string, Set<string>>())
    const add = (source: string, to: string | undefined) => {
      if (!to || to === source || !now.byRef.has(source)) return
      from.set(to, (from.get(to) ?? new Set()).add(source))
    }
    const read = (source: string, text = '') => { for (const m of text.matchAll(LINK)) add(source, resolve(m[1])?.ref) }
    const refs = new Map<string, string>()
    for (const n of visible('notes')) { refs.set(n.id, noteRef(n)); read(noteRef(n), n.body) }
    for (const m of visible('maps')) { refs.set(m.id, `map-${m.id}`); read(`map-${m.id}`, m.body) }
    for (const b of visible('battles')) { refs.set(b.id, `battle-${b.id}`); read(`battle-${b.id}`, b.body) }
    for (const m of visible('markers')) {
      const source = `marker-${m.id}`
      refs.set(m.id, source)
      read(source, m.body)
      add(source, markerLink(m.linkNote)?.ref)
      if (m.linkMap) add(source, `map-${m.linkMap}`)
    }
    for (const c of visible('characters')) {
      read(`character-${c.id}`, c.story)
      for (const i of c.items) if (i.from) add(`character-${c.id}`, `item-${i.from}`)
    }
    // Players never have these.
    for (const s of visible('secrets')) {
      const source = refs.get(s.id)
      if (source) [s.body, ...(s.stats?.actions.map((a) => a.text) ?? [])].forEach((t) => read(source, t))
    }
  }
  return [...(now.from.get(ref) ?? [])].map((r) => now.byRef.get(r)!).sort((a, b) => a.title.localeCompare(b.title))
}

/** A marker keeps the id of a note, or the address of any other page. */
export function markerLink(link: string): Target | undefined {
  const n = link ? visible('notes').find((x) => x.id === link) : undefined
  return link ? targetOf(n ? noteRef(n) : link) : undefined
}

/** Points links written with an old title at the page's new title, in everything the current person may edit. */
export function renameLinks(old: string, ref: string) {
  const t = targetOf(ref)
  if (!t) return
  const was = old.trim().toLowerCase()
  const to = linkTo(t).slice(2, -2)
  const fix = (text: string) => text.replace(LINK, (whole, title: string, label?: string) => (title.trim().toLowerCase() !== was ? whole : `[[${label ? `${to.split('|')[0]}|${label}` : to}]]`))
  for (const c of ['notes', 'maps', 'battles', 'markers'] as const) {
    for (const d of visible(c)) if (d.body && fix(d.body) !== d.body && editable(c, d)) update(c, d.id, { body: fix(d.body) })
  }
  for (const c of visible('characters')) if (fix(c.story) !== c.story && editable('characters', c)) update('characters', c.id, { story: fix(c.story) })
  for (const s of visible('secrets')) {
    const body = s.body && fix(s.body)
    const actions = s.stats?.actions.map((a) => ({ ...a, text: fix(a.text) }))
    if (body !== s.body || actions?.some((a, i) => a.text !== s.stats!.actions[i].text)) putSecret(s.id, { ...(body !== s.body && { body }), ...(s.stats && { stats: { ...s.stats, actions: actions! } }) })
  }
}
