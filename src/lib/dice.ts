import type { Die, Roll } from './types'

export type Mode = 'normal' | 'adv' | 'dis'
export interface RollResult extends Pick<Roll, 'expr' | 'dice' | 'total' | 'natural'> {}

interface Term {
  sign: 1 | -1
  count: number
  sides: number
  keep?: { from: 'h' | 'l'; n: number }
  flat?: number
}

const MAX_DICE = 200

/** Unbiased random integer from 1 to `sides`. */
export function rollDie(sides: number): number {
  const limit = Math.floor(0x1_0000_0000 / sides) * sides
  const buf = new Uint32Array(1)
  do crypto.getRandomValues(buf)
  while (buf[0] >= limit)
  return (buf[0] % sides) + 1
}

/** Reads notation such as "2d6+3", "4d6kh3" or "d20 - 1". Returns null when it isn't a roll. */
export function parse(expr: string): Term[] | null {
  if (/[\dd]\s+\d/i.test(expr)) return null
  const s = expr.toLowerCase().replace(/\s+/g, '').replace(/[−–]/g, '-')
  if (!s) return null
  const re = /([+-]?)(?:(\d*)d(\d+|%)(?:k([hl])(\d+))?|(\d+))/y
  const terms: Term[] = []
  let dice = 0
  while (re.lastIndex < s.length) {
    const at = re.lastIndex
    const m = re.exec(s)
    if (!m || (at > 0 && !m[1])) return null
    const sign = m[1] === '-' ? -1 : 1
    if (m[6] !== undefined) {
      terms.push({ sign, count: 0, sides: 0, flat: Number(m[6]) })
      continue
    }
    const count = m[2] ? Number(m[2]) : 1
    const sides = m[3] === '%' ? 100 : Number(m[3])
    dice += count
    if (count < 1 || sides < 2 || sides > 1000 || dice > MAX_DICE) return null
    terms.push({ sign, count, sides, keep: m[4] ? { from: m[4] as 'h' | 'l', n: Number(m[5]) } : undefined })
  }
  return terms
}

export function signed(n: number): string {
  return n < 0 ? `−${-n}` : `+${n}`
}

/** "1d20" plus a modifier, written so that parse() can read it back. */
export function d20(mod: number): string {
  return mod === 0 ? '1d20' : `1d20${mod < 0 ? '-' : '+'}${Math.abs(mod)}`
}

export function roll(expr: string, mode: Mode = 'normal', crit = false, die = rollDie): RollResult | null {
  const terms = parse(expr)
  if (!terms) return null
  // Advantage applies to a plain single d20 and to nothing else.
  const d20Term = terms.find((t) => t.sides === 20 && t.count === 1 && !t.keep)
  const dice: Die[] = []
  let total = 0
  let natural: Roll['natural'] = ''
  for (const t of terms) {
    if (t.flat !== undefined) {
      total += t.sign * t.flat
      continue
    }
    const swung = t === d20Term && mode !== 'normal'
    const count = swung ? 2 : crit ? t.count * 2 : t.count
    const keep = swung ? { from: mode === 'adv' ? 'h' : 'l', n: 1 } : t.keep && { ...t.keep, n: crit ? t.keep.n * 2 : t.keep.n }
    const rolled: Die[] = Array.from({ length: count }, () => ({ sides: t.sides, value: die(t.sides), dropped: false }))
    if (keep) {
      const order = [...rolled].sort((a, b) => (keep.from === 'h' ? b.value - a.value : a.value - b.value))
      order.slice(keep.n).forEach((d) => (d.dropped = true))
    }
    const kept = rolled.filter((d) => !d.dropped)
    total += t.sign * kept.reduce((sum, d) => sum + d.value, 0)
    if (t === d20Term) natural = kept[0].value === 20 ? 'crit' : kept[0].value === 1 ? 'fumble' : ''
    dice.push(...rolled)
  }
  const suffix = (d20Term && mode !== 'normal' ? (mode === 'adv' ? ' with advantage' : ' with disadvantage') : '') + (crit ? ' critical' : '')
  return { expr: expr.trim() + suffix, dice, total, natural }
}
