import { damageExpr } from './ddb'
import { abilityMod, newId, profBonus } from './rules'
import type { Attack, Character, ItemFacts, Note } from './types'

export const ITEM_TYPES = ['Weapon', 'Armor', 'Potion', 'Scroll', 'Ring', 'Wand', 'Staff', 'Rod', 'Wondrous item', 'Gear'] as const
export const RARITIES = ['Common', 'Uncommon', 'Rare', 'Very rare', 'Legendary', 'Artifact'] as const

export const blankItem = (): ItemFacts => ({ type: 'Wondrous item', rarity: '', attunement: false, weight: '', value: '', roll: '', usedUp: false, ability: 'str', bonus: 0, damage: '' })

export const itemLine = (i: ItemFacts) =>
  [i.type, i.rarity.toLowerCase(), i.attunement ? 'requires attunement' : ''].filter(Boolean).join(', ')

/** Attack line for a weapon in this character's hands, counting them as proficient. */
export function weaponAttack(c: Character, name: string, i: ItemFacts): Omit<Attack, 'id'> {
  const ability = i.ability === 'finesse' ? Math.max(abilityMod(c, 'str'), abilityMod(c, 'dex')) : abilityMod(c, i.ability)
  const extra = ability + i.bonus
  const dice = damageExpr(i.damage)
  const damage = dice && extra ? i.damage.replace(dice, `${dice}${extra > 0 ? '+' : '-'}${Math.abs(extra)}`) : i.damage
  return { name, bonus: profBonus(c) + extra, damage, notes: '' }
}

/** What changes on a sheet when this item is added. More of the same item only raises the number carried. */
export function giveItem(c: Character, note: Note, qty = 1): Partial<Character> {
  const i = { ...blankItem(), ...note.item }
  if (c.items.some((x) => x.from === note.id)) return { items: c.items.map((x) => (x.from === note.id ? { ...x, qty: x.qty + qty } : x)) }
  return {
    items: [...c.items, { id: newId(), name: note.title, qty, weight: i.weight, from: note.id, roll: i.roll, usedUp: i.usedUp }],
    ...(i.type === 'Weapon' && i.damage && { attacks: [...c.attacks, { ...weaponAttack(c, note.title, i), id: newId() }] }),
  }
}
