import { signed } from './dice'
import { ABILITIES, abilityMod, blankCharacter, mod, newId, profBonus, saveBonus, SKILLS, skillBonus, spellAttack } from './rules'
import type { Ability, Character, Prof } from './types'

/*
 * Reads the character sheet PDF that D&D Beyond exports. The export has no
 * document-level form: each value sits in a named widget on its page, with
 * irregular names ("DEXmod ", "Wpn2 AtkBonus "). Names are therefore compared
 * without case, spaces or punctuation, and anything missing is reported
 * instead of failing the import.
 */

export interface Field {
  name: string
  value: string
  page: number
  /** Distance from the bottom of the page. */
  y: number
}

interface PdfDoc {
  numPages: number
  getPage(n: number): Promise<{ getAnnotations(): Promise<any[]> }>
}

export async function readFields(doc: PdfDoc): Promise<Field[]> {
  const out: Field[] = []
  for (let page = 1; page <= doc.numPages; page++) {
    for (const a of await (await doc.getPage(page)).getAnnotations()) {
      if (a.subtype !== 'Widget' || !a.fieldName) continue
      const raw = Array.isArray(a.fieldValue) ? a.fieldValue.join(', ') : a.fieldValue
      const value = String(raw ?? '').replace(/\r\n?/g, '\n').trim()
      if (value && value !== 'Off') out.push({ name: a.fieldName, value, page, y: a.rect?.[1] ?? 0 })
    }
  }
  return out
}

export async function readPdf(file: Blob): Promise<Field[]> {
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  try {
    return await readFields(await task.promise)
  } finally {
    task.destroy()
  }
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
const SKILL_ALIASES: Record<string, string[]> = { 'Animal Handling': ['animalhandling', 'animal'] }

export interface ImportResult {
  character: Character
  /** Plain-language list of parts the PDF did not give. */
  missing: string[]
}

export function characterFromFields(fields: Field[], ownerId: string): ImportResult {
  const map = new Map<string, string>()
  for (const f of fields) {
    const key = norm(f.name)
    if (!map.has(key)) map.set(key, f.value)
  }
  const text = (...names: string[]) => names.map((n) => map.get(norm(n))).find(Boolean) ?? ''
  const num = (...names: string[]): number | null => {
    const m = text(...names).replace(/[−–]/g, '-').replace(/(\d),(?=\d{3})/g, '$1').match(/[+-]?\d+/)
    return m ? Number(m[0]) : null
  }
  const missing: string[] = []
  const need = <T,>(value: T | null | '', label: string, fallback: T): T => {
    if (value === null || value === '') {
      missing.push(label)
      return fallback
    }
    return value as T
  }

  if (!text('CharacterName') && !text('CLASS LEVEL') && num('STR') === null) {
    throw new Error("This PDF doesn't have the fields of a D&D Beyond character sheet. Export it again from the character page and don't print it to PDF, because printing removes the fields.")
  }

  const c = blankCharacter(newId(), ownerId)
  c.name = need(text('CharacterName'), 'Name', c.name)
  c.species = text('RACE', 'SPECIES')
  c.background = text('BACKGROUND')
  c.alignment = text('ALIGNMENT')

  const classLevel = need(text('CLASS LEVEL', 'CLASS & LEVEL'), 'Class and level', '')
  const levels = [...classLevel.matchAll(/\d+/g)].map((m) => Number(m[0]))
  c.level = Math.max(1, Math.min(20, levels.reduce((a, b) => a + b, 0) || 1))
  c.className = levels.length > 1 ? classLevel : classLevel.replace(/\s*\d+\s*$/, '')

  const gotScores = ABILITIES.map(({ key }) => {
    // Some sheet layouts swap the big and small numbers; a sign marks the modifier.
    const score = [text(key), text(`${key}mod`)].find((v) => /^\d+$/.test(v))
    if (score) c.abilities[key] = Number(score)
    return Boolean(score)
  })
  if (gotScores.includes(false)) missing.push('Some ability scores')

  const pb = num('ProfBonus', 'Proficiency Bonus')
  if (pb !== null && pb !== profBonus(c)) c.profOverride = pb

  for (const { key, name } of ABILITIES) {
    const total = num(`ST ${name}`)
    const extra = total === null ? 0 : total - abilityMod(c, key)
    c.saves[key] = Boolean(text(`${key}Prof`)) || (total !== null && extra >= profBonus(c))
    if (total !== null) setMisc(c, `save:${key}`, total - saveBonus(c, key))
  }
  let gotSkills = 0
  for (const skill of Object.keys(SKILLS)) {
    const names = SKILL_ALIASES[skill] ?? [skill]
    const total = num(...names)
    const mark = text(...names.map((n) => `${n}Prof`)).toUpperCase()
    const prof: Prof = mark.startsWith('E') ? 2 : mark.startsWith('H') ? 0.5 : mark ? 1 : 0
    if (prof) c.skills[skill] = prof
    if (total === null) continue
    gotSkills++
    setMisc(c, skill, total - skillBonus(c, skill))
  }
  if (gotSkills < Object.keys(SKILLS).length) missing.push('Some skill bonuses')

  c.ac = need(num('AC'), 'Armor class', 10)
  c.maxHp = need(num('MaxHP', 'Max HP'), 'Hit point maximum', 8)
  c.hp = Math.max(0, Math.min(c.maxHp, num('CurrentHP') ?? c.maxHp))
  c.tempHp = Math.max(0, num('TempHP') ?? 0)
  c.speed = text('Speed').replace(/\s*\(walking\)/i, '') || c.speed
  c.initMisc = (num('Init', 'Initiative') ?? mod(c.abilities.dex)) - mod(c.abilities.dex)
  c.hitDice = text('Total').match(/\d+\s*d\s*\d+(?:\s*\+\s*\d+\s*d\s*\d+)*/i)?.[0] ?? `${c.level}d8`
  c.coins = { cp: num('CP') ?? 0, sp: num('SP') ?? 0, ep: num('EP') ?? 0, gp: num('GP') ?? 0, pp: num('PP') ?? 0 }

  for (let i = 1; i <= 12; i++) {
    const name = i === 1 ? text('Wpn Name', 'Wpn Name 1') : text(`Wpn Name ${i}`)
    if (!name) continue
    const hit = text(`Wpn${i} AtkBonus`)
    const isSave = /[a-z]/i.test(hit)
    c.attacks.push({
      id: newId(), name, bonus: isSave ? 0 : num(`Wpn${i} AtkBonus`) ?? 0,
      damage: text(`Wpn${i} Damage`), notes: [isSave ? hit : '', text(`Wpn Notes ${i}`)].filter(Boolean).join(', '),
    })
  }
  if (!c.attacks.length) missing.push('Attacks')

  const ability = norm(text('spellCastingAbility0', 'SpellcastingAbility')).slice(0, 3)
  if (ABILITIES.some((a) => a.key === ability)) {
    c.spellAbility = ability as Ability
    const attack = num('spellAtkBonus0')
    if (attack !== null) setMisc(c, 'spell', attack - spellAttack(c))
  }
  readSpells(fields, text, c)

  for (const key of map.keys()) {
    const n = key.match(/^eqname(\d+)$/)?.[1]
    if (n === undefined) continue
    c.items.push({ id: newId(), name: map.get(key)!, qty: num(`Eq Qty${n}`) ?? 1, weight: text(`Eq Weight${n}`).replace(/^--$/, '') })
  }
  if (!c.items.length) missing.push('Equipment')

  const numbered = (prefix: string) =>
    [...map.keys()].filter((k) => new RegExp(`^${prefix}\\d+$`).test(k)).sort((a, b) => Number(a.slice(prefix.length)) - Number(b.slice(prefix.length))).map((k) => map.get(k)!)
      // Boxes break in the middle of sentences, so only a new entry starts a new line.
      .reduce((all, part) => all + (!all ? '' : /^(\*|===|\|)/.test(part) ? '\n\n' : ' ') + part, '')
  c.features = splitFeatures(numbered('featurestraits'))
  if (!c.features.length) missing.push('Features and traits')
  const actions = numbered('actions')
  if (actions) c.features.push({ id: newId(), name: 'Actions', text: tidyHeadings(actions) })
  c.proficiencies = tidyHeadings(text('ProficienciesLang'))

  c.story = (
    [
      ['Personality', text('PersonalityTraits')], ['Ideals', text('Ideals')], ['Bonds', text('Bonds')], ['Flaws', text('Flaws')],
      ['Appearance', text('Appearance')], ['Backstory', text('Backstory')], ['Allies', text('AlliesOrganizations')],
      ['Notes', numbered('additionalnotes')],
    ] as const
  ).filter(([, v]) => v).map(([k, v]) => `### ${k}\n${tidyHeadings(v)}`).join('\n\n')
  return { character: c, missing }
}

function setMisc(c: Character, key: string, extra: number) {
  if (extra) c.misc[key] = extra
}

/** Spells are listed under level headings, so they are read from top to bottom. */
function readSpells(fields: Field[], text: (...n: string[]) => string, c: Character) {
  const rows = fields
    .map((f) => ({ ...f, key: norm(f.name) }))
    .filter((f) => /^spell(name|header|slotheader)\d+$/.test(f.key))
    .sort((a, b) => a.page - b.page || b.y - a.y)
  let level = 0
  for (const f of rows) {
    if (f.key.startsWith('spellheader')) level = Number(f.value.match(/(\d)\s*(?:st|nd|rd|th)/i)?.[1] ?? 0)
    if (!f.key.startsWith('spellname')) continue
    const n = f.key.slice('spellname'.length)
    c.spells.push({
      id: newId(), name: f.value.replace(/\s*\[R\]$/i, ' (ritual)'), level,
      // The export lists only spells that are ready to cast, each with an empty circle ("O") to tick.
      prepared: level === 0 || Boolean(text(`spellPrepared${n}`)),
      notes: [text(`spellCastingTime${n}`), text(`spellRange${n}`), text(`spellSaveHit${n}`), text(`spellDuration${n}`)].filter((v) => v && v !== '--').join(', '),
    })
  }
  // The slot count shares its number with the heading beside it.
  for (const f of rows.filter((r) => r.key.startsWith('spellslotheader'))) {
    const n = f.key.slice('spellslotheader'.length)
    const lvl = Number(text(`spellHeader${n}`).match(/(\d)\s*(?:st|nd|rd|th)/i)?.[1] ?? 0)
    const max = Number(f.value.match(/(\d+)\s*slot/i)?.[1] ?? 0)
    if (lvl && max) c.slots[lvl - 1] = { max, used: 0 }
  }
}

/** "=== TOOLS ===" becomes "Tools:". */
const tidyHeadings = (s: string) =>
  s.replace(/^[ \t]*===\s*(.+?)\s*===[ \t]*$/gm, (_, h: string) => `${h[0].toUpperCase()}${h.slice(1).toLowerCase()}:`)

function splitFeatures(src: string) {
  return src
    .replace(/^\s*===.*===\s*$/gm, '')
    .split(/^\s*\*\s+/m)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const [first, ...rest] = part.split('\n')
      const long = first.length > 90
      return { id: newId(), name: long ? 'Feature' : first.split('•')[0].trim(), text: (long ? part : rest.join('\n')).trim() }
    })
}

/** The part of a damage entry that can be rolled: "1d8+3" from "1d8+3 Slashing". */
export function damageExpr(damage: string): string {
  return damage.match(/\d*d\d+(?:\s*[+\-−]\s*(?:\d*d)?\d+)*/i)?.[0] ?? ''
}
const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
export const summary = (c: Character) =>
  `${c.name}, level ${c.level} ${[c.species, c.className].filter(Boolean).join(' ')}. AC ${c.ac}, ${c.maxHp} hit points, proficiency ${signed(profBonus(c))}. ${count(c.attacks.length, 'attack')}, ${count(c.spells.length, 'spell')}, ${count(c.items.length, 'item')}, ${count(c.features.length, 'feature')}.`
