import { mod, newId } from './rules'
import type { Ability, MonsterAction, MonsterStats } from './types'

export const SIZES: Record<MonsterStats['size'], number> = { Tiny: 0.5, Small: 1, Medium: 1, Large: 2, Huge: 3, Gargantuan: 4 }
export const RATINGS = ['0', '1/8', '1/4', '1/2', ...Array.from({ length: 30 }, (_, i) => String(i + 1))]
export const GROUPS: Record<MonsterAction['group'], string> = { trait: 'Traits', action: 'Actions', bonus: 'Bonus actions', reaction: 'Reactions', legendary: 'Legendary actions' }

export const blankStats = (): MonsterStats => ({
  size: 'Medium', type: '', alignment: '', ac: 10, hp: 10, hpDice: '', speed: '30 ft.', cr: '1',
  abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, saves: [],
  skills: '', defenses: '', senses: '', languages: '', actions: [],
})
export const blankAction = (group: MonsterAction['group']): MonsterAction => ({ id: newId(), group, name: '', hit: 0, damage: '', text: '' })

/** "1/4" as 0.25. */
export const rating = (cr: string) => {
  const [a, b] = cr.split('/').map(Number)
  return b ? a / b : a || 0
}
export const monsterProf = (s: MonsterStats) => Math.max(2, Math.ceil(rating(s.cr) / 4) + 1)
export const monsterSave = (s: MonsterStats, a: Ability) => mod(s.abilities[a]) + (s.saves.includes(a) ? monsterProf(s) : 0)
export const monsterInitiative = (s: MonsterStats) => s.init ?? mod(s.abilities.dex)
export const monsterLine = (s: MonsterStats) => [`${s.size}${s.orSize ? ` or ${s.orSize}` : ''}${s.type ? ` ${s.type}` : ' creature'}`, s.alignment].filter(Boolean).join(', ')
