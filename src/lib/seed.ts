import { blankCharacter } from './rules'
import type { Change } from './backend'
import { blankItem } from './items'
import type { Ability, Character, CollectionName, Collections, ItemFacts, MarkerIcon, Prof, Visibility } from './types'

/*
 * Made-up sample campaign. This repository is public, so real campaign notes,
 * maps and secrets must never be added here.
 */
export function seed(): Change[] {
  const out: Change[] = []
  const now = Date.now()
  let tick = 0
  const add = <C extends CollectionName>(c: C, doc: Omit<Collections[C], 'visibility' | 'by' | 'updated'> & { visibility?: Visibility; by?: string }) =>
    out.push({ c, id: doc.id, doc: { visibility: 'party', by: 'dm', updated: now - 1000 * tick++, ...doc } as unknown as Collections[C] })

  const next = new Date(now + 5 * 864e5)
  const local = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}T18:30`
  const day = (ago: number) => {
    const d = new Date(now - ago * 864e5)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }

  add('campaign', { id: 'main', name: 'The Lantern Coast', tagline: 'The lighthouses are going dark, one by one.', nextSession: local, activeBattle: 'crypt' })
  add('users', { id: 'dm', name: 'DM', role: 'dm' })
  add('users', { id: 'p1', name: 'Player one', role: 'player' })
  add('users', { id: 'p2', name: 'Player two', role: 'player' })
  add('users', { id: 'p3', name: 'Player three', role: 'player' })

  add('notes', { id: 's3', kind: 'session', number: 3, date: day(6), title: 'Bells under the water', body: `The party followed the sound of bells into the [[Drowned Crypt]] beneath Gull's Rest.

- **Maren** worked out that the bells ring just before each lighthouse fails.
- **Oskar** pried open the north door and set off a very loud trap.
- **Isolde** spoke to a drowned lamplighter, who asked for his lantern back.

We stopped at the edge of the flooded hall, with something moving in the pool.

> "Bring the light down to us, or we will come up for it."` })
  add('secrets', { id: 's3', visibility: 'dm', body: `The thing in the pool is the first keeper. It leaves if the party gives it **any** lit lantern.

If they fight, two more drowned arrive on round 3.` })
  add('notes', { id: 's2', kind: 'session', number: 2, date: day(20), title: 'The keeper of Gull\'s Rest', body: `The lighthouse keeper has been missing for nine days. His logbook ends mid-sentence, and the last page is soaked in salt water.

The harbormaster offered **150 gp** to anyone who relights the lamp. See [[Gull's Rest]].` })
  add('notes', { id: 's1', kind: 'session', number: 1, date: day(34), title: 'A wet road to Harrowmere', body: `Three strangers shared a wagon out of Harrowmere in the rain, and shared a ditch shortly after.

The wagon driver swore the coast had *four* lights last night. The party could only count three.` })
  add('notes', { id: 's4', visibility: 'dm', kind: 'session', number: 4, date: day(-5), title: 'Prep: the first keeper', body: `**Open with** the pool stirring and a roll for initiative.

1. The flooded hall, using the battle map.
2. The keeper's bargain.
3. The second bell rings on the Isle of Tarn.` })
  add('notes', { id: 'gulls', kind: 'lore', number: 0, date: '', title: "Gull's Rest", body: `A fishing town of about 400 people below the oldest lighthouse on the coast. Everyone here can tell you which light is which by its color.

**Known people**
- [[Harbormaster Bryn]], tired and generous
- [[Old Tolly]], who sells rope and rumors` })
  add('notes', { id: 'oar', parent: 'gulls', kind: 'lore', number: 0, date: '', title: 'The Split Oar', body: 'The only inn in town. The stew is always fish, and the rooms above the kitchen are the warm ones.' })
  add('notes', { id: 'cellar', parent: 'oar', visibility: 'dm', kind: 'lore', number: 0, date: '', title: 'The cellar', body: 'A bricked-up tunnel leads down to the [[Drowned Crypt]].' })
  add('notes', { id: 'cryptlore', kind: 'lore', number: 0, date: '', title: 'Drowned Crypt', body: `Burial place of the first lamplighters, flooded two centuries ago. The entrance is a stair behind the chapel in [[Gull's Rest]].` })
  add('notes', { id: 'choir', visibility: 'dm', kind: 'lore', number: 0, date: '', title: 'The Salt Choir', body: 'The cult behind the bells. They believe the lighthouses keep a drowned god asleep, and they are right.' })

  const npc = (id: string, title: string, facts: Partial<Collections['notes']>, body: string, secret = '') => {
    add('notes', { id, kind: 'npc', number: 0, date: '', title, body, ...facts })
    if (secret) add('secrets', { id, visibility: 'dm', body: secret })
  }
  npc('bryn', 'Harbormaster Bryn', { role: 'harbormaster', species: 'Human', place: "Gull's Rest", attitude: 'friendly', fate: 'alive' }, "Tired, generous and always holding a cold cup of tea. She offered the party 150 gp to relight the lamp in [[Gull's Rest]].", 'She found the missing logbook page and is too scared to mention it.')
  npc('tolly', 'Old Tolly', { role: 'rope seller', species: 'Gnome', place: "Gull's Rest docks", attitude: 'neutral', fate: 'alive' }, 'Sells rope and rumors. The rope is better.')
  npc('edda', 'Edda Marsh', { role: 'lighthouse keeper', species: 'Human', place: "Last seen at Gull's Rest", attitude: 'unknown', fate: 'missing' }, "Keeper of the oldest light on the coast. She has been missing for nine days, and her logbook ends mid-sentence.")
  npc('cantor', 'The Cantor', { role: 'leader of the Salt Choir', species: 'Elf', place: 'Choir Rock', attitude: 'hostile', fate: 'alive', visibility: 'dm' }, 'Speaks softly and never blinks near the sea. Leads [[The Salt Choir]].', 'Wants the last light out before the new moon.')

  add('notes', { id: 'drowned', visibility: 'dm', kind: 'monster', number: 0, date: '', title: 'Drowned lamplighter', body: 'Bloated, barnacled and dressed in a lamplighter\'s coat. It hums the same four notes as the bells.' })
  add('secrets', { id: 'drowned', visibility: 'dm', body: 'Will not enter the light of a lit lantern unless ordered to.', stats: {
    size: 'Medium', type: 'undead', alignment: 'neutral evil', ac: 12, hp: 22, hpDice: '4d8+4', speed: '20 ft., swim 40 ft.', cr: '1/2',
    abilities: { str: 15, dex: 10, con: 13, int: 7, wis: 10, cha: 6 }, saves: ['con'], skills: 'Stealth +2', defenses: 'Resists cold. Immune to poison.', senses: 'Darkvision 60 ft.', languages: 'Understands Common', actions: [
      { id: 'd1', group: 'trait', name: 'Waterlogged', hit: 0, damage: '', text: 'Fire damage it takes is halved while it stands in water.' },
      { id: 'd2', group: 'action', name: 'Rusted hook', hit: 4, damage: '1d8+2 slashing', text: 'Melee, reach 5 ft.' },
      { id: 'd3', group: 'reaction', name: 'Drag under', hit: 0, damage: '', text: 'When a creature within 5 ft. falls prone in water, it moves the creature 10 ft. deeper.' },
    ] } })
  const item = (id: string, title: string, facts: Partial<ItemFacts>, body: string, extra: Partial<Collections['notes']> = {}) =>
    add('notes', { id, kind: 'item', number: 0, date: '', title, body, item: { ...blankItem(), ...facts }, ...extra })
  item('tonic', 'Lamp oil tonic', { type: 'Potion', rarity: 'Common', weight: '1 lb.', value: '40 gp', roll: '2d4+2 healing', usedUp: true }, 'Glows faintly and tastes exactly as it sounds. Drink it to regain hit points.')
  item('cutlass', "Keeper's cutlass", { type: 'Weapon', rarity: 'Uncommon', weight: '3 lb.', damage: '1d6 slashing', bonus: 1, ability: 'finesse' }, 'The blade gives off dim light for 5 feet whenever a lighthouse is in sight.')
  item('bell', 'Bell of the deep', { type: 'Wondrous item', rarity: 'Rare', attunement: true, weight: '2 lb.' }, 'Rings without a sound. Everyone who should have heard it feels cold.', { visibility: 'dm' })

  add('maps', { id: 'coast', name: 'The Lantern Coast', image: 'builtin:coast', width: 2000, height: 1300 })
  const marker = (id: string, x: number, y: number, icon: MarkerIcon, title: string, body: string, extra: Partial<Collections['markers']> = {}) =>
    add('markers', { id, mapId: 'coast', x: x / 2000, y: y / 1300, icon, title, body, linkNote: '', linkMap: '', ...extra })
  marker('m1', 1185, 715, 'port', "Gull's Rest", 'Fishing town below the oldest lighthouse. The party is staying at the Split Oar.', { linkNote: 'gulls' })
  marker('m2', 285, 478, 'castle', 'Harrowmere', 'Walled market city where the party met.')
  marker('m3', 725, 432, 'cave', 'Hollowback Pass', 'The only road north. Snowed in until spring.')
  marker('m4', 860, 895, 'camp', 'Fenwatch', 'A ranger post on the edge of the Low Fens.')
  marker('m5', 1612, 872, 'town', 'Tarnhold', 'Capital of the Isle of Tarn. Its light is still burning.')
  marker('m6', 430, 1125, 'quest', 'Lamp Island', 'The first light to go dark. Nobody has been back.')
  marker('m7', 1500, 265, 'ruin', 'Choir Rock', 'Meeting place of the Salt Choir. The party has not heard of it yet.', { visibility: 'dm', linkNote: 'choir' })
  marker('m8', 545, 655, 'danger', 'Wickwood ambush', 'Four bandits, if the party travels by night.', { visibility: 'dm' })

  const hero = (id: string, ownerId: string, patch: Partial<Character>, skills: Record<string, Prof>, saves: Ability[]) => {
    const base = blankCharacter(id, ownerId)
    saves.forEach((s) => (base.saves[s] = true))
    add('characters', { ...base, ...patch, skills, by: 'dm' })
  }
  const slots = (...max: number[]) => Array.from({ length: 9 }, (_, i) => ({ max: max[i] ?? 0, used: 0 }))
  hero('maren', 'p1', {
    name: 'Maren Voss', species: 'Human', className: 'Wizard', level: 5, background: 'Sage', alignment: 'Neutral good', color: '#2f57c9',
    abilities: { str: 8, dex: 14, con: 14, int: 18, wis: 12, cha: 10 }, ac: 12, hp: 27, maxHp: 32, hitDice: '5d6', spellAbility: 'int',
    slots: [{ max: 4, used: 1 }, { max: 3, used: 0 }, { max: 2, used: 1 }, ...slots().slice(3)],
    attacks: [
      { id: 'a1', name: 'Fire Bolt', bonus: 7, damage: '2d10 fire', notes: 'Range 120 ft.' },
      { id: 'a2', name: 'Quarterstaff', bonus: 2, damage: '1d6-1 bludgeoning', notes: 'Versatile (1d8)' },
    ],
    spells: [
      { id: 'sp1', name: 'Fire Bolt', level: 0, prepared: true, notes: 'Action, 120 ft.' }, { id: 'sp2', name: 'Light', level: 0, prepared: true, notes: 'Action, touch, 1 hour' },
      { id: 'sp3', name: 'Magic Missile', level: 1, prepared: true, notes: 'Action, 120 ft., 3 darts of 1d4+1' }, { id: 'sp4', name: 'Shield', level: 1, prepared: true, notes: 'Reaction, +5 AC' },
      { id: 'sp5', name: 'Misty Step', level: 2, prepared: true, notes: 'Bonus action, 30 ft.' }, { id: 'sp6', name: 'Fireball', level: 3, prepared: true, notes: 'Action, 150 ft., Dex save, 8d6' },
    ],
    items: [{ id: 'i1', name: 'Spellbook', qty: 1, weight: '3 lb.' }, { id: 'i2', name: 'Waterlogged logbook', qty: 1, weight: '2 lb.' }, { id: 'i3', name: 'Potion of Healing', qty: 2, weight: '1 lb.' }],
    coins: { cp: 0, sp: 14, ep: 0, gp: 62, pp: 0 }, features: [{ id: 'f1', name: 'Arcane Recovery', text: 'Once per long rest, recover spell slots with a combined level of 3 or lower after a short rest.' }],
    proficiencies: 'Languages: Common, Elvish, Draconic', story: '### Bonds\nHer brother kept the light on Lamp Island.',
  }, { Arcana: 1, History: 1, Investigation: 1, Insight: 1 }, ['int', 'wis'])
  hero('oskar', 'p2', {
    name: 'Oskar Reed', species: 'Halfling', className: 'Rogue', level: 5, background: 'Criminal', alignment: 'Chaotic good', color: '#b5341c', speed: '30 ft.',
    abilities: { str: 10, dex: 18, con: 14, int: 13, wis: 10, cha: 14 }, ac: 15, hp: 38, maxHp: 38, hitDice: '5d8',
    attacks: [{ id: 'a1', name: 'Shortsword', bonus: 7, damage: '1d6+4 piercing', notes: 'Finesse, light' }, { id: 'a2', name: 'Shortbow', bonus: 7, damage: '1d6+4 piercing', notes: 'Range 80/320 ft.' }, { id: 'a3', name: 'Sneak Attack', bonus: 0, damage: '3d6', notes: 'Once per turn' }],
    items: [{ id: 'i1', name: "Thieves' tools", qty: 1, weight: '1 lb.' }, { id: 'i2', name: 'Rope (50 ft.)', qty: 1, weight: '5 lb.' }],
    coins: { cp: 8, sp: 3, ep: 0, gp: 41, pp: 0 }, features: [{ id: 'f1', name: 'Cunning Action', text: 'Dash, Disengage or Hide as a bonus action.' }, { id: 'f2', name: 'Uncanny Dodge', text: 'Use a reaction to halve the damage of an attack you can see.' }],
    proficiencies: "Languages: Common, Halfling, Thieves' Cant",
  }, { Stealth: 2, 'Sleight of Hand': 2, Acrobatics: 1, Deception: 1, Perception: 1, Investigation: 1 }, ['dex', 'int'])
  hero('isolde', 'p3', {
    name: 'Isolde Fenn', species: 'Dwarf', className: 'Cleric', level: 5, background: 'Acolyte', alignment: 'Lawful good', color: '#7a4a9e',
    abilities: { str: 14, dex: 10, con: 16, int: 10, wis: 18, cha: 12 }, ac: 18, hp: 31, maxHp: 43, hitDice: '5d8', spellAbility: 'wis',
    slots: [{ max: 4, used: 2 }, { max: 3, used: 1 }, { max: 2, used: 0 }, ...slots().slice(3)],
    attacks: [{ id: 'a1', name: 'Warhammer', bonus: 5, damage: '1d8+2 bludgeoning', notes: 'Versatile (1d10)' }],
    spells: [
      { id: 'sp1', name: 'Sacred Flame', level: 0, prepared: true, notes: 'Action, 60 ft., Dex save, 2d8 radiant' }, { id: 'sp2', name: 'Bless', level: 1, prepared: true, notes: 'Action, 30 ft., concentration' },
      { id: 'sp3', name: 'Cure Wounds', level: 1, prepared: true, notes: 'Action, touch' }, { id: 'sp4', name: 'Spirit Guardians', level: 3, prepared: true, notes: 'Action, concentration, 3d8' },
    ],
    items: [{ id: 'i1', name: 'Chain mail', qty: 1, weight: '55 lb.' }, { id: 'i2', name: 'Holy symbol', qty: 1, weight: '1 lb.' }],
    coins: { cp: 0, sp: 0, ep: 0, gp: 28, pp: 1 }, features: [{ id: 'f1', name: 'Channel Divinity', text: 'Twice per long rest.' }], proficiencies: 'Languages: Common, Dwarvish',
  }, { Insight: 1, Religion: 1, Medicine: 1, Persuasion: 1 }, ['wis', 'cha'])

  const revealed: string[] = []
  const reveal = (x: number, y: number, w: number, h: number) => {
    for (let c = x; c < x + w; c++) for (let r = y; r < y + h; r++) revealed.push(`${c},${r}`)
  }
  reveal(0, 5, 9, 7)
  reveal(9, 3, 8, 10)
  add('battles', {
    id: 'crypt', name: 'Drowned Crypt', image: 'builtin:crypt', width: 1680, height: 1120, cols: 24, offsetX: 0, offsetY: 0,
    showGrid: true, feet: 5, fog: true, revealed, round: 1, turn: 't2',
  })
  const token = (id: string, name: string, color: string, col: number, row: number, initiative: number | null, extra: Partial<Collections['tokens']> = {}) =>
    add('tokens', { id, battleId: 'crypt', name, color, col, row, size: 1, characterId: '', image: '', initiative, conditions: [], ...extra })
  token('t1', 'Maren Voss', '#2f57c9', 8, 8, 14, { characterId: 'maren' })
  token('t2', 'Oskar Reed', '#b5341c', 10, 6, 21, { characterId: 'oskar' })
  token('t3', 'Isolde Fenn', '#7a4a9e', 9, 9, 9, { characterId: 'isolde' })
  token('t4', 'The first keeper', '#1d5b52', 12, 7, 17, { size: 2 })
  token('t5', 'Drowned one', '#4a6b3a', 19, 6, 11, { visibility: 'dm' })
  token('t6', 'Drowned two', '#4a6b3a', 21, 9, 11, { visibility: 'dm' })
  add('secrets', { id: 't4', visibility: 'dm', hp: 58, maxHp: 58 })
  add('secrets', { id: 't5', visibility: 'dm', hp: 22, maxHp: 22, monster: 'drowned' })
  add('secrets', { id: 't6', visibility: 'dm', hp: 22, maxHp: 22, monster: 'drowned' })
  return out
}
