import official from '../src/data/srd-monsters.json'
import { PDFDocument, PDFName } from 'pdf-lib'
import { CENTERED, panCrop, zoomCrop } from '../src/lib/crop'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { describe, expect, it } from 'vitest'
import { canEdit, canSee } from '../src/lib/access'
import { characterFromFields, damageExpr, readFields } from '../src/lib/ddb'
import { parse, roll } from '../src/lib/dice'
import { gridFromName, tooBig } from '../src/lib/images'
import { blankItem, giveItem } from '../src/lib/items'
import { readAttack, readMonsters } from '../src/lib/monster-import'
import { blankStats, monsterProf, monsterSave } from '../src/lib/monsters'
import { linkedFrom, linkTo, renameLinks, resolve, suggest, targetOf } from '../src/lib/links'
import { linkWiki } from '../src/lib/markdown'
import { applyDamage, blankCharacter, saveBonus, skillBonus } from '../src/lib/rules'
import { get, put, putSecret, setMe, update } from '../src/lib/store'
import { branch, noteTree } from '../src/lib/tree'
import { seed } from '../src/lib/seed'
import type { Note } from '../src/lib/types'

const queue = (...v: number[]) => () => v.shift()!

describe('dice', () => {
  it('reads and rejects notation', () => {
    expect(roll('2d6+3', 'normal', false, queue(4, 5))!.total).toBe(12)
    expect(roll('d20 - 1', 'normal', false, queue(10))!.total).toBe(9)
    expect(roll('4d6kh3', 'normal', false, queue(1, 6, 5, 4))!.total).toBe(15)
    for (const bad of ['', 'abc', '2d', '0d6', '1d1', '999d6', '2d6+', '1d6 2']) expect(parse(bad), bad).toBeNull()
  })
  it('applies advantage and disadvantage to one d20', () => {
    const adv = roll('1d20+5', 'adv', false, queue(3, 20))!
    expect(adv).toMatchObject({ total: 25, natural: 'crit' })
    expect(adv.dice.map((d) => d.dropped)).toEqual([true, false])
    expect(roll('1d20+5', 'dis', false, queue(1, 20))!).toMatchObject({ total: 6, natural: 'fumble' })
  })
  it('doubles the dice and not the modifier on a critical', () => {
    expect(roll('1d8+3', 'normal', true, queue(8, 2))!.total).toBe(13)
  })
  it('stays in range', () => {
    for (let i = 0; i < 500; i++) {
      const t = roll('1d6')!.total
      expect(t >= 1 && t <= 6).toBe(true)
    }
  })
})

describe('who sees what', () => {
  const docs = seed()
  const get = ((c: string, id: string) => docs.find((d) => d.c === c && d.id === id)?.doc ?? undefined) as Parameters<typeof canSee>[3]
  const player = get('users', 'p1')!
  const see = (c: Parameters<typeof canSee>[0], id: string) => canSee(c, get(c, id)!, player, get)
  it('hides DM content from players', () => {
    expect(see('notes', 's3')).toBe(true)
    expect(see('notes', 's4')).toBe(false)
    expect(see('notes', 'bryn')).toBe(true)
    expect(see('notes', 'cantor')).toBe(false)
    expect(see('markers', 'm7')).toBe(false)
    expect(see('tokens', 't5')).toBe(false)
    for (const d of docs.filter((d) => d.c === 'secrets')) expect(see('secrets', d.id)).toBe(false)
  })
  it('hides shared markers that sit on a hidden map', () => {
    const hidden = { ...get('maps', 'coast')!, visibility: 'dm' as const }
    expect(canSee('markers', get('markers', 'm1')!, player, ((c: string, id: string) => (c === 'maps' ? hidden : get(c as 'maps', id))) as typeof get)).toBe(false)
  })
  it('lets players edit only their own character and token', () => {
    expect(canEdit('characters', get('characters', 'maren')!, player, get)).toBe(true)
    expect(canEdit('characters', get('characters', 'oskar')!, player, get)).toBe(false)
    expect(canEdit('tokens', get('tokens', 't1')!, player, get)).toBe(true)
    expect(canEdit('tokens', get('tokens', 't4')!, player, get)).toBe(false)
    expect(canEdit('notes', get('notes', 's3')!, player, get)).toBe(false)
  })
})

describe('helpers', () => {
  it('uses temporary hit points first', () => {
    expect(applyDamage({ ...blankCharacter('a', 'b'), hp: 8, tempHp: 5 }, 7)).toEqual({ tempHp: 0, hp: 6 })
  })
  it('reads grid size from file names', () => {
    expect(gridFromName('Crypt [30x20].jpg', 3000, 2000)).toBe(30)
    expect(gridFromName('Crypt_9600x5400.png', 9600, 5400)).toBeNull()
    expect(gridFromName('Crypt 20x30 gridless.png', 3000, 2000)).toBe(30)
  })
  it('links only pages the reader can see, and escapes the label', () => {
    const find = (t: string) => (t === 'Town' ? 'npc-x1' : null)
    expect(linkWiki('[[Town|the town]] [[Secret]] [[a<b]]', find)).toBe('<a href="#npc-x1">the town</a> Secret a&#60;b')
  })
  it('finds the dice in a damage entry', () => {
    expect(damageExpr('1d8+3 Slashing')).toBe('1d8+3')
    expect(damageExpr('5')).toBe('')
  })
})

/** Builds a PDF shaped like D&D Beyond's: named widgets and no document-level form. */
async function samplePdf(values: Record<string, string>) {
  const doc = await PDFDocument.create()
  const page = doc.addPage([600, 1400])
  const form = doc.getForm()
  let y = 1380
  for (const [name, value] of Object.entries(values)) {
    const f = form.createTextField(name)
    if (value.includes('\n')) f.enableMultiline()
    f.setText(value)
    f.addToPage(page, { x: 10, y: (y -= 14), width: 300, height: 12 })
  }
  doc.catalog.delete(PDFName.of('AcroForm'))
  return doc.save({ updateFieldAppearances: false })
}

describe('D&D Beyond PDF', () => {
  it('reads widgets from a PDF without a form', async () => {
    const data = await samplePdf({
      CharacterName: 'Test Hero', 'CLASS  LEVEL': 'Fighter 3 / Wizard 2', RACE: 'Elf', STR: '16', STRmod: '+3', DEX: '14', 'DEXmod ': '+2',
      CON: '14', INT: '+3', INTmod: '16', WIS: '10', CHA: '8', ProfBonus: '+3', 'ST Strength': '+7', StrProf: '•', 'ST Dexterity': '+2',
      Acrobatics: '+2', 'Stealth ': '+8', StealthProf: 'E', Arcana: '+7', ArcanaProf: 'P', AC: '18', MaxHP: '44', CurrentHP: '--', Init: '+4', Total: '3d10+2d6',
      'Wpn Name': 'Longsword', 'Wpn1 AtkBonus': '+6', 'Wpn1 Damage': '1d8+3 Slashing', 'Wpn Name 2': 'Burning Hands', 'Wpn2 AtkBonus ': 'DEX 14', 'Wpn2 Damage ': '3d6 Fire',
      'Eq Name0': 'Rope', 'Eq Qty0': '2', 'Eq Weight0': '10 lb.', spellCastingAbility0: 'INT', spellAtkBonus0: '+7',
      spellHeader0: '=== CANTRIPS ===', spellName0: 'Light', spellHeader1: '=== 1st LEVEL ===', spellSlotHeader1: '3 Slots OOO', spellName1: 'Shield', spellPrepared1: 'O', Speed: '30 ft. (Walking)', ProficienciesLang: '=== TOOLS ===\nLute',
      FeaturesTraits1: '=== FIGHTER FEATURES ===\n\n* Second Wind • PHB 72\nRegain hit points.\n\n* Action Surge • PHB 72\nTake another',
      FeaturesTraits2: 'action.',
    })
    const fields = await readFields(await getDocument({ data }).promise as never)
    const { character: c, missing } = characterFromFields(fields, 'p1')
    expect(c).toMatchObject({ name: 'Test Hero', level: 5, ac: 18, hp: 44, maxHp: 44, initMisc: 2, hitDice: '3d10+2d6', ownerId: 'p1', spellAbility: 'int' })
    expect(c.abilities).toEqual({ str: 16, dex: 14, con: 14, int: 16, wis: 10, cha: 8 })
    expect(saveBonus(c, 'str')).toBe(7) // includes +1 from an item
    expect([skillBonus(c, 'Stealth'), skillBonus(c, 'Arcana'), c.skills.Stealth]).toEqual([8, 7, 2])
    expect(c.attacks.map((a) => [a.name, a.bonus, a.notes])).toEqual([['Longsword', 6, ''], ['Burning Hands', 0, 'DEX 14']])
    expect(c.spells.map((s) => [s.name, s.level, s.prepared])).toEqual([['Light', 0, true], ['Shield', 1, true]])
    expect(c.slots[0].max).toBe(3)
    expect(c.items[0]).toMatchObject({ name: 'Rope', qty: 2 })
    expect(c.features.map((f) => f.name)).toEqual(['Second Wind', 'Action Surge'])
    expect(c.features[1].text).toBe('Take another action.')
    expect([c.speed, c.proficiencies]).toEqual(['30 ft.', 'Tools:\nLute'])
    expect(missing).toEqual(['Some skill bonuses'])
  })
  it('explains when the PDF is something else', () => {
    expect(() => characterFromFields([], 'p1')).toThrow(/D&D Beyond/)
  })
})

it('portrait framing moves with the drag and never leaves the picture', () => {
  // A picture twice as wide as tall in a 100px frame has 100px to spare sideways, none up or down.
  expect(panCrop(CENTERED, 20, 20, 100, 2)).toEqual({ x: 0.3, y: 0.5, zoom: 1 })
  expect(panCrop(CENTERED, -500, 0, 100, 2).x).toBe(1)
  const zoomed = zoomCrop(CENTERED, 2)
  expect(panCrop(zoomed, 0, 10, 100, 1)).toEqual({ x: 0.5, y: 0.4, zoom: 2 })
  expect(zoomCrop(CENTERED, 0.2).zoom).toBe(1)
  expect(zoomCrop(CENTERED, 99).zoom).toBe(5)
})

it('groups subnotes under main notes without losing any', () => {
  const n = (id: string, parent = '') => ({ id, parent, title: id, number: 0 }) as Note
  const ids = (list: Note[]) => list.map((x) => x.id)
  const tree = noteTree([n('b'), n('a10', 'a'), n('a'), n('a2', 'a'), n('deep', 'a2'), n('lost', 'gone')])
  expect(ids(tree.roots)).toEqual(['b', 'a', 'lost'])
  expect(ids(tree.children('a'))).toEqual(['a2', 'a10'])
  expect([...branch(tree, 'a')].sort()).toEqual(['a', 'a10', 'a2', 'deep'])
  // A loop falls back to the top level, and what hangs below it stays in place.
  const loop = noteTree([n('x', 'y'), n('y', 'x'), n('z', 'x')])
  expect(ids(loop.roots)).toEqual(['x', 'y'])
  expect(ids(loop.children('x'))).toEqual(['z'])
})

it('puts items on a sheet', () => {
  const c = { ...blankCharacter('c', 'p'), level: 5 }
  c.abilities.dex = 16
  const sword = { id: 'n1', title: 'Moonblade', item: { ...blankItem(), type: 'Weapon', damage: '1d8 slashing', bonus: 1, ability: 'finesse' } } as Note
  const once = { ...c, ...giveItem(c, sword) }
  expect(once.attacks[0]).toMatchObject({ name: 'Moonblade', bonus: 7, damage: '1d8+4 slashing' })
  const twice = { ...once, ...giveItem(once, sword, 2) }
  expect(twice.items).toHaveLength(1)
  expect(twice.items[0].qty).toBe(3)
  expect(twice.attacks).toHaveLength(1)
})

it('works out monster numbers from the challenge rating', () => {
  const s = { ...blankStats(), cr: '1/4', saves: ['con' as const] }
  expect(monsterProf(s)).toBe(2)
  expect(monsterProf({ ...s, cr: '5' })).toBe(3)
  expect(monsterProf({ ...s, cr: '17' })).toBe(6)
  expect(monsterSave(s, 'con')).toBe(2)
  expect(monsterSave(s, 'dex')).toBe(0)
})

it('ships a complete set of official monsters', () => {
  expect(official).toHaveLength(330)
  expect(new Set(official.map((m) => m.id)).size).toBe(330)
  for (const { title, stats } of official) {
    const [n, sides, extra] = stats.hpDice.match(/(\d+)d(\d+)([+-]\d+)?/)!.slice(1).map((x) => Number(x ?? 0))
    expect(Math.floor((n * (sides + 1)) / 2 + extra), title).toBe(stats.hp)
    for (const a of stats.actions) if (a.hit) expect(a.text, `${title}: ${a.name}`).toContain(`+${a.hit}`)
  }
})

describe('picture size limit', () => {
  it('allows 35 MB and refuses anything above it', () => {
    const limit = 35 * 1024 * 1024
    expect(tooBig(limit)).toBe('')
    expect(tooBig(limit + 1)).toContain('35.1 MB')
  })
})

describe('monster import', () => {
  const written = `# My monsters

## 1. Pit Champion

A scarred fighter.

*Medium humanoid (human), chaotic evil*

- **Armor Class:** 16 (chain shirt, shield)
- **Hit Points:** 97 (13d8 + 39)
- **Speed:** 30 ft.

| Ability | Score | Modifier |
|---|---|---|
| STR | 18 | +4 |
| DEX | 14 | +2 |
| CON | 16 | +3 |
| INT | 9 | −1 |
| WIS | 11 | +0 |
| CHA | 15 | +2 |

- **Saving Throws:** STR +7, CON +8
- **Challenge Rating:** 5 (1,800 XP)

### Actions
- **Gladius.** *Melee Weapon Attack:* +7 to hit. *Hit:* 8 (1d8 + 4) slashing damage + **3 (1d6)** fire damage.

### Tactics
Weakest first.

**Gloom Eel**
*Large monstrosity, unaligned*
**AC** 13 | **HP** 45 (6d10 + 12) | **Speed** 10 ft., swim 50 ft.
**STR** 17 (+3) | **DEX** 14 (+2) | **CON** 14 (+2) | **INT** 2 (-4) | **WIS** 10 (+0) | **CHA** 5 (-3)
**CR** ½
**Amphibious.** It breathes both.
**Actions**
**Bite.** Melee Weapon Attack: +5 to hit. Hit: 1 piercing damage.
`
  it('reads several written-out stat blocks', async () => {
    const [a, b, ...rest] = await readMonsters(written)
    expect(rest).toEqual([])
    expect(a.title).toBe('Pit Champion')
    expect(a.stats).toMatchObject({ size: 'Medium', ac: 16, hp: 97, hpDice: '13d8+39', cr: '5', abilities: { str: 18, dex: 14, con: 16, int: 9, wis: 11, cha: 15 }, saves: ['str', 'con'] })
    expect(a.stats.actions).toMatchObject([{ group: 'action', name: 'Gladius', hit: 7, damage: '1d8+4 slashing plus 1d6 fire' }])
    expect(a.notes).toContain('A scarred fighter.')
    expect(a.notes).toContain('Weakest first.')
    expect(a.problems).toEqual([expect.stringContaining('Constitution +8')])
    expect(b.title).toBe('Gloom Eel')
    expect(b.stats).toMatchObject({ size: 'Large', ac: 13, hp: 45, speed: '10 ft., swim 50 ft.', cr: '1/2' })
    expect(b.stats.actions).toMatchObject([{ group: 'trait', name: 'Amphibious' }, { group: 'action', name: 'Bite', hit: 5, damage: '1 piercing' }])
  })
  it('reads Obsidian stat blocks and skips links to other monsters', async () => {
    const list = await readMonsters('Text\n\n```statblock\nname: Skygge\nsize: Medium\ntype: undead\nac: 12\nhp: 16\nhit_dice: 3d8 + 3\nstats: [6, 14, 13, 6, 10, 8]\nsaves:\n  - dexterity: 4\ncr: 1/2\nactions:\n  - name: Drain\n    desc: Cold touch.\n    attack_bonus: 4\n    damage_dice: 2d6\n    damage_bonus: 2\n```\n\n```statblock\nmonster: Goblin\n```\n')
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ title: 'Skygge', problems: [], stats: { cr: '1/2', saves: ['dex'], actions: [{ name: 'Drain', hit: 4, damage: '2d6+2' }] } })
  })
  it('reads dice without an average, and ignores bonuses given to others', () => {
    expect(readAttack('The target also takes **1d6 necrotic damage**.')).toEqual({ hit: 0, damage: '1d6 necrotic' })
    expect(readAttack('One ally gains +1 to hit until its next turn.')).toEqual({ hit: 0, damage: '' })
  })
  it('finds nothing in ordinary notes', async () => {
    expect(await readMonsters('# Session 3\n\nMedium armor, heavy rain.\nThe party went north.')).toEqual([])
  })
})

describe('links between pages', () => {
  const doc = { by: 'dm', updated: 0, visibility: 'party' as const }
  const note = (id: string, kind: Note['kind'], title: string, body = '', more = {}) => put('notes', { ...doc, id, kind, title, body, number: 0, date: '', ...more })
  put('users', { ...doc, id: 'dm', name: 'DM', role: 'dm' })
  put('users', { ...doc, id: 'ann', name: 'Ann', role: 'player' })
  note('n1', 'lore', 'Harbor', 'Ask [[Bryn]] about the [[Old Crypt|crypt]].')
  note('p1', 'npc', 'Bryn', 'Fears [[grub]].')
  note('p2', 'npc', 'Bryn')
  note('m1', 'monster', 'Grub', '', { visibility: 'dm' })
  putSecret('m1', { body: 'Serves [[Bryn]].' })
  put('battles', { ...doc, id: 'b1', name: 'Old Crypt', body: 'Below the [[Harbor]].', image: '', width: 1, height: 1, cols: 5, offsetX: 0, offsetY: 0, showGrid: true, feet: 5, fog: false, revealed: [], round: 1, turn: '' })
  put('maps', { ...doc, id: 'w1', name: 'World', image: '', width: 1, height: 1 })
  put('markers', { ...doc, id: 'k1', mapId: 'w1', x: 0, y: 0, icon: 'cave', title: 'Stairs', body: '', linkNote: 'battle-b1', linkMap: '' })
  const from = (ref: string) => linkedFrom(ref).map((t) => t.ref)

  it('finds pages of every kind, by name or address', () => {
    expect(['harbor', ' Grub ', 'Old Crypt', 'World', 'Stairs', 'npc-p2'].map((x) => resolve(x)?.ref)).toEqual(['note-n1', 'monster-m1', 'battle-b1', 'map-w1', 'marker-k1', 'npc-p2'])
    expect(resolve('Nowhere')).toBeUndefined()
    expect(suggest('cry').map((t) => t.ref)).toEqual(['battle-b1'])
  })
  it('links by address when two pages share a name', () => {
    expect(linkTo(targetOf('npc-p1')!)).toBe('[[Bryn]]')
    expect(linkTo(targetOf('npc-p2')!)).toBe('[[npc-p2|Bryn]]')
  })
  it('lists what links to a page, and keeps hidden pages from players', () => {
    expect(from('npc-p1')).toEqual(['monster-m1', 'note-n1'])
    expect(from('battle-b1')).toEqual(['note-n1', 'marker-k1'])
    expect(from('monster-m1')).toEqual(['npc-p1'])
    setMe('ann')
    expect(from('npc-p1')).toEqual(['note-n1'])
    expect(resolve('Grub')).toBeUndefined()
    expect(suggest('grub')).toEqual([])
    setMe('dm')
  })
  it('follows a page to its new name', () => {
    update('battles', 'b1', { name: 'New Crypt' })
    renameLinks('Old Crypt', 'battle-b1')
    update('notes', 'p1', { title: 'Bryn the Bold' })
    renameLinks('Bryn', 'npc-p1')
    expect(get('notes', 'n1')!.body).toBe('Ask [[Bryn the Bold]] about the [[New Crypt|crypt]].')
    expect(get('secrets', 'm1')!.body).toBe('Serves [[Bryn the Bold]].')
  })
})
