import { blankStats, monsterSave, RATINGS, SIZES } from './monsters'
import { ABILITIES, mod, newId } from './rules'
import type { Ability, MonsterAction, MonsterStats } from './types'

export interface FoundMonster {
  title: string
  stats: MonsterStats
  /** Text around the stat block, such as tactics or lore. Kept as DM notes. */
  notes: string
  /** Things to check by hand. */
  problems: string[]
}

type Group = MonsterAction['group']
const SIZE = Object.keys(SIZES).join('|')
const NUMBER = '[+\\-−–]\\s?\\d+'
const toNumber = (s: string) => Number(s.replace(/\s/g, '').replace(/[−–]/, '-'))
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
/** Text without Markdown marks. Only for reading facts; descriptions keep theirs. */
const plain = (s: string) => s.replace(/^[\s>]*(?:#{1,6}\s+|[-*•+]\s+)?/, '').replace(/\*+|(?<!\w)_+|_+(?!\w)|`|\\/g, '').trim()

/** Finds the attack bonus and damage dice in a description. */
export function readAttack(text: string): { hit: number; damage: string } {
  const t = text.replace(/[*_]/g, '')
  const hit = t.match(new RegExp(`(?<!\\b(?:gains?|gets?|has|have)\\s(?:an?\\s)?)(${NUMBER})\\s+to hit`, 'i')) ?? t.match(new RegExp(`Attack(?: Roll)?:\\s*(${NUMBER})`, 'i'))
  const part = /(?:\d+\s*)?(?:\(|\b)(\d*d\d+(?:\s*[+\-−–]\s*\d+)?)\)?\s+(?:non)?(?:magical\s+)?([a-z]+)\s+damage/gi
  const parts: string[] = []
  let end = 0
  for (const m of t.matchAll(part)) {
    // Only what is dealt together: "or 8 (1d10 + 3) with two hands" is another choice.
    if (parts.length && !/^\s*,?\s*(?:plus|and|\+)\s*$/i.test(t.slice(end, m.index))) break
    parts.push(`${m[1].replace(/\s/g, '').replace(/[−–]/, '-')} ${m[2].toLowerCase()}`)
    end = m.index + m[0].length
  }
  const flat = !parts.length && t.match(/Hit:\s*(\d+)\s+([a-z]+)\s+damage/i)
  return { hit: hit ? toNumber(hit[1]) : 0, damage: flat ? `${flat[1]} ${flat[2].toLowerCase()}` : parts.join(' plus ') }
}

const deed = (group: Group, name: string, text: string, given?: { hit: number; damage: string }): MonsterAction => {
  const read = group === 'trait' ? { hit: 0, damage: '' } : readAttack(text)
  return { id: newId(), group, name: name.trim(), text: text.trim(), hit: given?.hit || read.hit, damage: read.damage || given?.damage || '' }
}

function readRating(text: string): string | null {
  const t = text.replace(/½/, '1/2').replace(/¼/, '1/4').replace(/⅛/, '1/8').replace(/^0?\.5$/, '1/2').replace(/^0?\.25$/, '1/4').replace(/^0?\.125$/, '1/8')
  const found = t.match(/\d+\s*\/\s*\d+|\d+/)?.[0].replace(/\s/g, '')
  return found && RATINGS.includes(found) ? found : null
}

const defenses = (d: Partial<Record<'resist' | 'immune' | 'weak' | 'conditions', string>>) =>
  [d.resist && `Resists ${d.resist}.`, (d.immune || d.conditions) && `Immune to ${[d.immune, d.conditions].filter(Boolean).join('; ')}.`, d.weak && `Vulnerable to ${d.weak}.`].filter(Boolean).join(' ')

/** The size, type and alignment in "Medium undead, neutral evil". */
function readKind(line: string): Pick<MonsterStats, 'size' | 'orSize' | 'type' | 'alignment'> | null {
  const m = plain(line).replace(/^(?:Size(?: (?:and|&) type)?|Type)\s*:\s*/i, '').match(new RegExp(`^(${SIZE})(?:(?:\\s+or\\s+|\\s*/\\s*)(${SIZE}))?\\s+([^,.]+?(?:\\([^)]*\\))?)(?:\\s*,\\s*([^.]{3,60}))?$`, 'i'))
  if (!m) return null
  return { size: capital(m[1].toLowerCase()) as MonsterStats['size'], ...(m[2] && { orSize: capital(m[2].toLowerCase()) }), type: m[3].trim(), alignment: m[4]?.trim() ?? '' }
}

/** Notes saves that don't follow from the scores and challenge, since the site works them out. */
function checkSaves(f: FoundMonster, given: Partial<Record<Ability, number>>) {
  f.stats.saves = ABILITIES.map((a) => a.key).filter((k) => given[k] !== undefined && given[k] !== mod(f.stats.abilities[k]))
  const odd = f.stats.saves.filter((k) => given[k] !== monsterSave(f.stats, k))
  if (odd.length) {
    const list = odd.map((k) => `${ABILITIES.find((a) => a.key === k)!.name} ${given[k]! < 0 ? '' : '+'}${given[k]}`).join(', ')
    f.problems.push(`Written with a save of ${list}, which the site works out differently. The original is in the DM notes`)
    f.notes = `${f.notes}\n\nSaves as written: ${list}.`.trim()
  }
}

const SECTIONS: [RegExp, Group][] = [
  [/^(?:special )?(?:traits|abilities|features)$/i, 'trait'],
  [/^actions$/i, 'action'],
  [/^bonus actions$/i, 'bonus'],
  [/^reactions$/i, 'reaction'],
  [/^(?:legendary|mythic) actions$/i, 'legendary'],
]
const sectionOf = (line: string) => {
  const t = plain(line).replace(/\s*(?:\([^)]*\))?\s*:?$/, '')
  return SECTIONS.find(([re]) => re.test(t))?.[1]
}

const FIELDS: [string, RegExp][] = [
  ['ac', /^(?:Armou?r Class(?: \(AC\))?|AC)\b/i],
  ['hp', /^(?:Hit Points(?: \(HP\))?|HP)\b/i],
  ['speed', /^Speed\b/i],
  ['init', /^Initiative\b/i],
  ['saves', /^(?:Saving Throws|Saves)\b/i],
  ['skills', /^Skills\b/i],
  ['resist', /^(?:Damage )?Resistances?\b/i],
  ['conditions', /^Condition Immunit(?:ies|y)\b/i],
  ['immune', /^(?:Damage )?Immunit(?:ies|y)\b/i],
  ['weak', /^(?:Damage )?Vulnerabilit(?:ies|y)\b/i],
  ['senses', /^Senses\b/i],
  ['languages', /^Languages?\b/i],
  ['gear', /^Gear\b/i],
  ['cr', /^(?:Challenge(?: Rating)?(?: \(CR\))?|CR)\b/i],
  ['', /^Proficiency Bonus\b/i],
]
/** Reads "**Armor Class** 17 (natural armor)" or "| Speed | 30 ft. |" as a name and a value. */
function readField(line: string): [string, string] | null {
  const t = plain(line).replace(/^\|\s*/, '').replace(/\s*\|$/, '')
  for (const [key, re] of FIELDS) {
    const m = t.match(re)
    if (m) return [key, t.slice(m[0].length).replace(/^[\s:|.]+/, '').trim()]
  }
  return null
}

const RULE = /^\s*(?:[-*_=]\s*){3,}$/
const level = (line: string) => line.match(/^[\s>]*(#{1,6})\s/)?.[1].length ?? 0
const allBold = (line: string) => /^[\s>]*(\*\*\*?|__)[^*_]+\1:?\s*$/.test(line)

function readScores(text: string, stats: MonsterStats, saves: Partial<Record<Ability, number>>): boolean {
  const label = (a: (typeof ABILITIES)[number]) => `\\b(?:${a.name}|${a.key})\\b`
  // A row of names with the scores beneath it.
  const row = text.match(new RegExp(ABILITIES.map(label).join('[^\\dA-Za-z]*') + '([\\s\\S]*)', 'i'))
  if (row) {
    const scores = [...row[1].matchAll(/(?<![+\-−–\d.]\s?)\b(\d{1,2})\b(?!\))/g)].slice(0, 6).map((m) => Number(m[1]))
    if (scores.length < 6) return false
    ABILITIES.forEach((a, i) => (stats.abilities[a.key] = scores[i]))
    const line = row[1].split('\n').map(plain).find((l) => /^\|?\s*saves?\b/i.test(l))
    const bonuses = [...(line ?? '').matchAll(new RegExp(NUMBER, 'g'))].map((m) => toNumber(m[0]))
    if (bonuses.length === 6) ABILITIES.forEach((a, i) => (saves[a.key] = bonuses[i]))
    return true
  }
  // Each name next to its score, with the modifier and save after it in newer blocks.
  const found = ABILITIES.map((a) => text.match(new RegExp(`${label(a)}[^\\dA-Za-z+\\-−–]*(\\d{1,2})\\b(?:[^\\dA-Za-z+\\-−–]*(${NUMBER}))?(?:[^\\dA-Za-z+\\-−–]*(${NUMBER}))?`, 'i')))
  if (found.some((m) => !m)) return false
  ABILITIES.forEach((a, i) => {
    stats.abilities[a.key] = Number(found[i]![1])
    if (found[i]![3]) saves[a.key] = toNumber(found[i]![3])
  })
  return true
}

/** The name and text of a line such as "***Bite.*** Melee attack…". */
function readLead(line: string, marked: boolean): [string, string] | null {
  const t = line.replace(/^[\s>]*(?:[-*•+]\s+)?/, '')
  const m = t.match(/^(\*{2,3}|__|_\*\*|\*\*_)(.+?)(\*{2,3}|__|\*\*_|_\*\*)\s*(\([^)]*\))?\s*[.:–—-]?\s*(.*)$/)
  if (m) {
    const name = `${plain(m[2]).replace(/[.:]+$/, '')}${m[4] ? ` ${m[4]}` : ''}`
    return /^(?:(?:melee|ranged)\b.*\battack\b.*|hit|miss|trigger|response|failure|success|failure or success|at will|cantrips.*|\d+.*(?:level|day|slots?|each).*|[\d–-]+)$/i.test(name) ? null : [name, m[5]]
  }
  if (level(line) > 2) return [plain(line).replace(/[.:]+$/, ''), '']
  if (marked) return null
  const p = t.match(/^([A-Z][\w'’\-/ ]{1,50}(?:\([^)]*\))?)\.\s+(\S.*)$/)
  if (!p) return null
  const words = p[1].replace(/\([^)]*\)/, '').trim().split(' ')
  return words.length < 8 && words.every((w) => /^(?:[A-Z\d]|(?:of|the|and|to|in|with|from|for|a|an|on)$)/.test(w)) ? [p[1], p[2]] : null
}

function readBlock(title: string, kind: NonNullable<ReturnType<typeof readKind>>, before: string, lines: string[]): FoundMonster {
  const stats: MonsterStats = { ...blankStats(), ...kind }
  const f: FoundMonster = { title, stats, notes: before, problems: [] }
  const got: Record<string, string> = {}
  const saves: Partial<Record<Ability, number>> = {}
  const notes: string[] = []
  const deeds: { group: Group; name: string; text: string }[] = []
  const marked = lines.some((l) => /^[\s>]*(?:[-*•+]\s+)?(?:\*{2,3}|__|_\*\*)[^*_]+[.:]?(?:\*{2,3}|__|\*\*_)/.test(l) && !readField(l) && !sectionOf(l))
  let group: Group | 'notes' | '' = ''
  const scores: string[] = []
  for (const raw of lines) {
    const line = raw.replace(/^\s*>\s?/, '')
    if (RULE.test(line) || /^\s*(?:```|:::|\{\{|\}\})/.test(line)) continue
    const section = sectionOf(line)
    if (section) { group = section; continue }
    if (/^(?:lair actions?|regional effects?)$/i.test(plain(line).replace(/:$/, ''))) { group = 'notes'; notes.push(`### ${plain(line)}`); continue }
    if (!group || group === 'trait' && !deeds.length) {
      const field = readField(line)
      if (field) {
        const [key, value] = field
        if (key) got[key] ??= value
        // Some write "AC 15, HP 45 (6d10+12), Speed 30 ft." on one line.
        for (const piece of value.split(/\s*[|;,]\s*(?=(?:HP|Hit Points|Speed|CR|Challenge|Initiative)\b)|\s+(?=Initiative\b)/i).slice(1)) {
          const more = readField(piece)
          if (more?.[0]) got[more[0]] ??= more[1]
        }
        continue
      }
      if (/^\s*\|/.test(line) || new RegExp(`^(?:(?:${ABILITIES.map((a) => `${a.key}|${a.name}`).join('|')})\\b|[\\d\\s()+\\-−–|/]+$|saves?\\b|mod\\b|scores?\\b)`, 'i').test(plain(line))) { scores.push(line); continue }
    }
    // An unfamiliar heading, such as "Tactics", starts text for the DM.
    if (level(line) && level(line) < 4 && group !== 'notes' && !/\bper day\b|recharge/i.test(line) && (level(line) < 3 || !deeds.length || /^(?:tactics|lore|description|treasure|loot|notes?|background|encounters?|roleplay.*|habitat|appearance|history)\b/i.test(plain(line)))) group = 'notes'
    if (group === 'notes') { notes.push(line); continue }
    const lead = readLead(line, marked)
    if (lead) {
      if (!group) group = 'trait'
      deeds.push({ group, name: lead[0], text: lead[1] })
    } else if (line.trim() && group === 'legendary' && !deeds.some((d) => d.group === 'legendary')) deeds.push({ group, name: 'Legendary Action Uses', text: plain(line) })
    else if (deeds.length && deeds.at(-1)!.group === group) deeds.at(-1)!.text += `\n${line}`
    else if (line.trim()) notes.push(line)
  }

  const ac = got.ac?.match(/\d+/)
  if (ac) stats.ac = Number(ac[0])
  else f.problems.push('No armor class found')
  const armor = got.ac?.match(/^\d+\s*\(([^)]+)\)/)?.[1]
  if (got.gear) stats.gear = got.gear
  else if (armor && !/natural/i.test(armor)) stats.gear = capital(armor)
  const hp = got.hp?.match(/\d+/)
  if (hp) stats.hp = Math.max(1, Number(hp[0]))
  else f.problems.push('No hit points found')
  stats.hpDice = got.hp?.match(/\d+d\d+(?:\s*[+\-−–]\s*\d+)?/)?.[0].replace(/\s/g, '').replace(/[−–]/, '-') ?? ''
  if (got.speed) stats.speed = got.speed
  const init = got.init?.match(new RegExp(NUMBER))
  const cr = got.cr && readRating(got.cr)
  if (cr) stats.cr = cr
  else f.problems.push('No challenge rating found, so it is set to 1')
  if (!readScores(scores.map((l) => l.replace(/[*_]/g, '')).join('\n'), stats, saves)) f.problems.push('Ability scores not found, so they are all 10')
  if (init && toNumber(init[0]) !== mod(stats.abilities.dex)) stats.init = toNumber(init[0])
  for (const a of ABILITIES) {
    const m = got.saves?.match(new RegExp(`\\b(?:${a.name}|${a.key})\\b\\W*?(${NUMBER})`, 'i'))
    if (m) saves[a.key] = toNumber(m[1])
  }
  const dash = (s = '') => (/^[—–-]*$/.test(s) ? '' : s)
  stats.skills = dash(got.skills)
  stats.senses = capital(dash(got.senses))
  stats.languages = dash(got.languages)
  stats.defenses = defenses({ resist: dash(got.resist), immune: dash(got.immune), weak: dash(got.weak), conditions: dash(got.conditions) })
  stats.actions = deeds.map((d) => deed(d.group, d.name, d.text))
  if (!deeds.length) f.problems.push('No traits or actions found')
  f.notes = [before, notes.join('\n').trim()].filter(Boolean).join('\n\n')
  checkSaves(f, saves)
  return f
}

/** Reads every stat block written out in ordinary text or Markdown. */
function readText(text: string): FoundMonster[] {
  const lines = text.split('\n')
  const starts = lines.flatMap((l, i) => {
    const kind = readKind(l)
    // The type line is followed by armor class, which tells it from a sentence that starts with a size.
    return kind && lines.slice(i + 1).filter((x) => x.trim() && !RULE.test(x)).slice(0, 5).some((x) => readField(x)?.[0] === 'ac') ? [{ i, kind }] : []
  })
  /** Where each monster's name is: the line above its type, or the nearest heading when text sits between them. */
  const names = starts.map(({ i }, n) => {
    const from = n ? starts[n - 1].i + 1 : 0
    let above = i - 1
    while (above >= from && (!lines[above].trim() || RULE.test(lines[above]) || /^\s*(?:```|:::|\{\{)/.test(lines[above]))) above--
    const isName = (l: string) => level(l) > 0 || allBold(l) || (plain(l).length < 60 && !/[.!?]$/.test(plain(l)))
    for (let k = above; k >= from; k--) if (k === above ? isName(lines[k]) : level(lines[k])) return k
    return above >= from ? above : i
  })
  return starts.map(({ i, kind }, n) => {
    const name = names[n] === i ? '' : plain(lines[names[n]]).replace(/^\d+[.)]\s+/, '').replace(/:$/, '')
    const before = lines.slice(names[n] + 1, i).filter((l) => !RULE.test(l)).join('\n').trim()
    return readBlock(name || 'Unnamed', kind, before, lines.slice(i + 1, names[n + 1] ?? lines.length))
  })
}

type Raw = Record<string, unknown>
const isRaw = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v)
const asText = (v: unknown): string =>
  v === null || v === undefined ? '' : Array.isArray(v) ? v.map(asText).filter(Boolean).join(', ') : isRaw(v) ? Object.entries(v).map(([k, x]) => `${capital(k)} ${typeof x === 'number' && x >= 0 ? '+' : ''}${asText(x)}`).join(', ') : String(v)

/** Reads a monster kept as fields, the way Obsidian's Fantasy Statblocks plugin writes them. */
function readFields(raw: Raw, fallback: string): FoundMonster | null {
  const r: Raw = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k.toLowerCase().replace(/[\s-]+/g, '_'), v]))
  const scores = r.stats ?? r.abilities ?? r.ability_scores
  if ((r.ac ?? r.armor_class) === undefined && scores === undefined) return null
  const stats = blankStats()
  const f: FoundMonster = { title: asText(r.name ?? r.title) || fallback || 'Unnamed', stats, notes: asText(r.notes ?? r.description), problems: [] }
  const size = asText(r.size).match(new RegExp(`\\b(${SIZE})\\b`, 'i'))
  if (size) stats.size = capital(size[1].toLowerCase()) as MonsterStats['size']
  stats.type = [asText(r.type), asText(r.subtype) && `(${asText(r.subtype)})`].filter(Boolean).join(' ')
  stats.alignment = asText(r.alignment)
  const ac = asText(r.ac ?? r.armor_class).match(/\d+/)
  if (ac) stats.ac = Number(ac[0])
  else f.problems.push('No armor class found')
  const hp = asText(r.hp ?? r.hit_points).match(/\d+/)
  if (hp) stats.hp = Math.max(1, Number(hp[0]))
  else f.problems.push('No hit points found')
  stats.hpDice = asText(r.hit_dice ?? r.hit_points ?? r.hp).match(/\d+d\d+(?:\s*[+-]\s*\d+)?/)?.[0].replace(/\s/g, '') ?? ''
  if (r.speed) stats.speed = isRaw(r.speed) ? Object.entries(r.speed).map(([k, v]) => `${k === 'walk' ? '' : `${k} `}${asText(v)}${/\d$/.test(asText(v)) ? ' ft.' : ''}`).join(', ') : asText(r.speed)
  const cr = readRating(asText(r.cr ?? r.challenge ?? r.challenge_rating))
  if (cr) stats.cr = cr
  else f.problems.push('No challenge rating found, so it is set to 1')
  const given = ABILITIES.map((a, i) => Number(Array.isArray(scores) ? scores[i] : isRaw(scores) ? scores[a.key] ?? scores[a.name] ?? scores[a.name.toLowerCase()] : NaN))
  if (given.every((n) => n > 0)) ABILITIES.forEach((a, i) => (stats.abilities[a.key] = given[i]))
  else f.problems.push('Ability scores not found, so they are all 10')
  stats.skills = asText(r.skillsaves ?? r.skills)
  stats.senses = capital(asText(r.senses))
  stats.languages = asText(r.languages)
  stats.gear = asText(r.gear) || undefined
  if (!stats.gear) delete stats.gear
  stats.defenses = defenses({ resist: asText(r.damage_resistances ?? r.resistances), immune: asText(r.damage_immunities ?? r.immunities), weak: asText(r.damage_vulnerabilities ?? r.vulnerabilities), conditions: asText(r.condition_immunities) })
  const add = (group: Group, list: unknown) => {
    for (const a of Array.isArray(list) ? list : []) {
      if (!isRaw(a)) continue
      const dice = asText(a.damage_dice)
      const bonus = Number(a.damage_bonus) || 0
      stats.actions.push(deed(group, asText(a.name), asText(a.desc ?? a.description ?? a.text), { hit: Number(a.attack_bonus) || 0, damage: dice && !/[+-]/.test(dice) && bonus ? `${dice}${bonus > 0 ? '+' : ''}${bonus}` : dice }))
    }
  }
  add('trait', r.traits ?? r.special_abilities)
  if (Array.isArray(r.spells) && r.spells.length) {
    stats.actions.push(deed('trait', 'Spellcasting', r.spells.map((s) => (isRaw(s) ? Object.entries(s).map(([k, v]) => `*${k}:* ${asText(v)}`).join('\n\n') : asText(s))).join('\n\n')))
  }
  add('action', r.actions)
  add('bonus', r.bonus_actions)
  add('reaction', r.reactions)
  if (asText(r.legendary_description)) stats.actions.push(deed('legendary', 'Legendary Action Uses', asText(r.legendary_description)))
  add('legendary', r.legendary_actions)
  add('legendary', r.mythic_actions)
  for (const [key, name] of [['lair_actions', 'Lair actions'], ['regional_effects', 'Regional effects']]) {
    if (!Array.isArray(r[key]) || !(r[key] as unknown[]).length) continue
    f.notes = `${f.notes}\n\n### ${name}\n\n${(r[key] as unknown[]).map((x) => (isRaw(x) ? `**${asText(x.name)}.** ${asText(x.desc ?? x.description)}` : asText(x))).join('\n\n')}`.trim()
  }
  if (!stats.actions.length) f.problems.push('No traits or actions found')
  const saves: Partial<Record<Ability, number>> = {}
  const listed = asText(r.saves ?? r.saving_throws)
  for (const a of ABILITIES) {
    const m = listed.match(new RegExp(`\\b(?:${a.name}|${a.key})\\b\\W*?(${NUMBER})`, 'i'))
    if (m) saves[a.key] = toNumber(m[1])
  }
  checkSaves(f, saves)
  const init = Number(r.initiative ?? r.modifier)
  if (Number.isFinite(init) && init !== mod(stats.abilities.dex)) stats.init = init
  return f
}

/** Finds monsters in pasted text or a file: written-out stat blocks, Obsidian stat blocks, or JSON. */
export async function readMonsters(source: string, fileName = ''): Promise<FoundMonster[]> {
  const text = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ')
  const fallback = fileName.replace(/\.[^.]+$/, '')
  const fields = (v: unknown): FoundMonster[] => {
    if (Array.isArray(v)) return v.flatMap(fields)
    if (!isRaw(v)) return []
    const one = readFields(v, fallback)
    return one ? [one] : Object.values(v).filter(Array.isArray).flatMap(fields)
  }
  const { parse } = await import('yaml')
  const data = (s: string) => {
    try {
      return fields(parse(s))
    } catch {
      return null
    }
  }
  if (/^\s*[[{]/.test(text)) {
    const list = data(text)
    if (list?.length) return list
  }
  const found: FoundMonster[] = []
  const broken: FoundMonster[] = []
  const block = (inner: string) => {
    const list = data(inner)
    if (list?.length) found.push(...list)
    else if (readText(inner).length) return inner
    else if (list === null) broken.push({ title: inner.match(/^\s*name:\s*["']?([^"'\n]+)/m)?.[1].trim() || fallback || 'Unnamed', stats: blankStats(), notes: `\`\`\`\n${inner.trim()}\n\`\`\``, problems: ["The stat block couldn't be read, so its text is kept in the DM notes"] })
    return ''
  }
  const front = text.match(/^---\n([\s\S]*?)\n---(?:\n|$)/)
  const rest = (front && data(front[1])?.length ? block(front[1]) + text.slice(front[0].length) : text)
    .replace(/^[ \t>]*```(?:statblock|ya?ml|json)[^\n]*\n([\s\S]*?)^[ \t>]*```[ \t]*$/gm, (_, inner: string) => block(inner.replace(/^[ \t]*> ?/gm, '')))
  if (/\.ya?ml$/i.test(fileName) && !found.length) found.push(...(data(text) ?? []))
  return [...found, ...broken, ...readText(rest)]
}
