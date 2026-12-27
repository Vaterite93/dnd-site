import { roll, type Mode } from './dice'
import { newId } from './rules'
import { me, put } from './store'

/** How the next d20 is rolled. Goes back to normal after it is used. */
export const table = { mode: 'normal' as Mode, secret: false, listeners: new Set<() => void>() }
export function setTable(patch: Partial<Pick<typeof table, 'mode' | 'secret'>>) {
  Object.assign(table, patch)
  table.listeners.forEach((l) => l())
}

/** Rolls, records the result for the table, and returns the total (or null if it isn't a roll). `hide` keeps a DM's roll from the players. */
export function rollFor(who: string, label: string, expr: string, crit = false, hide = false): number | null {
  const isD20 = /(^|[^\d])1?d20(?!\d)/i.test(expr)
  const result = roll(expr, isD20 ? table.mode : 'normal', crit)
  if (!result) return null
  const user = me()
  put('rolls', { id: newId(), by: user.id, updated: 0, visibility: (table.secret || hide) && user.role === 'dm' ? 'dm' : 'party', who, label, ...result })
  if (isD20 && table.mode !== 'normal') setTable({ mode: 'normal' })
  return result.total
}
