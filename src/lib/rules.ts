import type { Ability, Character } from './types'

export const ABILITIES: { key: Ability; name: string }[] = [
  { key: 'str', name: 'Strength' },
  { key: 'dex', name: 'Dexterity' },
  { key: 'con', name: 'Constitution' },
  { key: 'int', name: 'Intelligence' },
  { key: 'wis', name: 'Wisdom' },
  { key: 'cha', name: 'Charisma' },
]

export const SKILLS: Record<string, Ability> = {
  Acrobatics: 'dex',
  'Animal Handling': 'wis',
  Arcana: 'int',
  Athletics: 'str',
  Deception: 'cha',
  History: 'int',
  Insight: 'wis',
  Intimidation: 'cha',
  Investigation: 'int',
  Medicine: 'wis',
  Nature: 'int',
  Perception: 'wis',
  Performance: 'cha',
  Persuasion: 'cha',
  Religion: 'int',
  'Sleight of Hand': 'dex',
  Stealth: 'dex',
  Survival: 'wis',
}

export const CONDITIONS = [
  'Blinded', 'Charmed', 'Concentrating', 'Deafened', 'Exhausted', 'Frightened', 'Grappled', 'Incapacitated',
  'Invisible', 'Paralyzed', 'Petrified', 'Poisoned', 'Prone', 'Restrained', 'Stunned', 'Unconscious',
]

export const mod = (score: number) => Math.floor((score - 10) / 2)
export const profBonus = (c: Character) => c.profOverride || Math.ceil(Math.max(1, Math.min(20, c.level)) / 4) + 1
export const abilityMod = (c: Character, a: Ability) => mod(c.abilities[a])
export const saveBonus = (c: Character, a: Ability) =>
  abilityMod(c, a) + (c.saves[a] ? profBonus(c) : 0) + (c.misc[`save:${a}`] ?? 0)
export const skillBonus = (c: Character, skill: string) =>
  abilityMod(c, SKILLS[skill]) + Math.floor((c.skills[skill] ?? 0) * profBonus(c)) + (c.misc[skill] ?? 0)
export const passive = (c: Character, skill: string) => 10 + skillBonus(c, skill)
export const initiative = (c: Character) => abilityMod(c, 'dex') + c.initMisc
export const spellAttack = (c: Character) =>
  c.spellAbility ? abilityMod(c, c.spellAbility) + profBonus(c) + (c.misc.spell ?? 0) : 0
export const spellDC = (c: Character) => 8 + spellAttack(c)

export function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(10))
  return Array.from(bytes, (b) => (b % 36).toString(36)).join('')
}

export function blankCharacter(id: string, ownerId: string): Character {
  return {
    id, ownerId, by: ownerId, visibility: 'party', updated: Date.now(),
    name: 'New character', species: '', className: '', level: 1, background: '', alignment: '', portrait: '', color: '#2f57c9',
    abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
    saves: { str: false, dex: false, con: false, int: false, wis: false, cha: false },
    skills: {}, misc: {}, profOverride: 0,
    ac: 10, speed: '30 ft.', initMisc: 0, hp: 8, maxHp: 8, tempHp: 0, hitDice: '1d8', hitDiceUsed: 0,
    deathSuccess: 0, deathFail: 0, inspiration: false,
    spellAbility: '', slots: Array.from({ length: 9 }, () => ({ max: 0, used: 0 })),
    attacks: [], spells: [], items: [], coins: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 }, features: [],
    proficiencies: '', story: '',
  }
}

/** Damage eats temporary hit points first; healing from 0 clears death saves. */
export function applyDamage(c: Character, amount: number): Partial<Character> {
  const absorbed = Math.min(c.tempHp, amount)
  return { tempHp: c.tempHp - absorbed, hp: Math.max(0, c.hp - (amount - absorbed)) }
}
export function applyHealing(c: Character, amount: number): Partial<Character> {
  const hp = Math.min(c.maxHp, c.hp + amount)
  return { hp, ...(hp > 0 ? { deathSuccess: 0, deathFail: 0 } : {}) }
}
export function longRest(c: Character): Partial<Character> {
  const total = hitDiceTotal(c)
  return {
    hp: c.maxHp, tempHp: 0, deathSuccess: 0, deathFail: 0,
    hitDiceUsed: Math.max(0, c.hitDiceUsed - Math.max(1, Math.floor(total / 2))),
    slots: c.slots.map((s) => ({ ...s, used: 0 })),
  }
}
export const hitDiceTotal = (c: Character) =>
  [...c.hitDice.matchAll(/(\d+)\s*d/gi)].reduce((n, m) => n + Number(m[1]), 0) || c.level
