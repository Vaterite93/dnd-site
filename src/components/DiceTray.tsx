import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { parse } from '../lib/dice'
import { rollFor, setTable, table } from '../lib/roller'
import { useStore, visible } from '../lib/store'
import type { Roll } from '../lib/types'
import { Icon } from './Icon'
import { DmTag, IconButton } from './ui'

const useTable = () =>
  useSyncExternalStore(
    (l) => { table.listeners.add(l); return () => table.listeners.delete(l) },
    () => `${table.mode}|${table.secret}`,
  )

export function ModeSwitch() {
  useTable()
  return (
    <div className="segmented" role="group" aria-label="Next d20 roll">
      {([['dis', 'Disadvantage'], ['normal', 'Normal'], ['adv', 'Advantage']] as const).map(([m, label]) => (
        <button key={m} type="button" aria-pressed={table.mode === m} onClick={() => setTable({ mode: m })}>
          {label}
        </button>
      ))}
    </div>
  )
}

const DiceList = ({ roll }: { roll: Roll }) => (
  <span className="dice">
    {roll.dice.slice(0, 24).map((d, i) => (
      <span key={i} className={`die ${d.dropped ? 'dropped' : ''} ${d.value === d.sides ? 'top' : d.value === 1 ? 'one' : ''}`} title={`d${d.sides}${d.dropped ? ', not counted' : ''}`}>
        {d.value}
      </span>
    ))}
    {roll.dice.length > 24 && <span>and {roll.dice.length - 24} more</span>}
  </span>
)

const nat = (r: Roll) => (r.natural === 'crit' ? 'Natural 20' : r.natural === 'fumble' ? 'Natural 1' : '')

export function DiceTray({ open, setOpen }: { open: boolean; setOpen: (o: boolean) => void }) {
  const { me } = useStore()
  useTable()
  const rolls = visible('rolls').sort((a, b) => b.updated - a.updated)
  const latest = rolls[0]
  const [expr, setExpr] = useState('')
  const [toast, setToast] = useState('')
  const seen = useRef(latest?.id)
  useEffect(() => {
    if (!latest || latest.id === seen.current) return
    seen.current = latest.id
    if (Date.now() - latest.updated > 10_000) return
    setToast(latest.id)
    const t = setTimeout(() => setToast(''), 6000)
    return () => clearTimeout(t)
  }, [latest])

  const bad = expr.trim() !== '' && !parse(expr)
  const submit = () => {
    if (expr.trim() && !bad) rollFor(me.name, 'Roll', expr)
  }
  const shown = !open && toast ? rolls.find((r) => r.id === toast) : undefined

  return (
    <>
      <div aria-live="polite">
        {shown && (
          <button type="button" className={`toast ${shown.natural}`} key={shown.id} onClick={() => setOpen(true)}>
            <strong>{shown.total}</strong>
            <span>
              {shown.who}: {shown.label}
              <small>{nat(shown) || shown.expr}</small>
            </span>
          </button>
        )}
      </div>
      {open && (
        <aside className="tray" aria-label="Dice">
          <header>
            <h2>Dice</h2>
            <IconButton icon="close" label="Close dice" onClick={() => setOpen(false)} />
          </header>
          <div className="quick">
            {[4, 6, 8, 10, 12, 20, 100].map((s) => (
              <button key={s} type="button" onClick={() => rollFor(me.name, `d${s}`, `1d${s}`)}>
                d{s}
              </button>
            ))}
          </div>
          <form onSubmit={(e) => { e.preventDefault(); submit() }}>
            <label htmlFor="dice-expr">Your own roll</label>
            <div className="row nowrap">
              <input id="dice-expr" type="text" value={expr} onChange={(e) => setExpr(e.target.value)} placeholder="2d6+3" aria-invalid={bad} autoComplete="off" />
              <button className="btn primary" disabled={!expr.trim() || bad}>Roll</button>
            </div>
            {bad && <p className="hint">Write it like 2d6+3, or 4d6kh3 to keep the highest three.</p>}
          </form>
          <ModeSwitch />
          {me.role === 'dm' && (
            <label className="check">
              <input type="checkbox" checked={table.secret} onChange={(e) => setTable({ secret: e.target.checked })} /> Hide my rolls from players
            </label>
          )}
          <ol className="log">
            {rolls.slice(0, 60).map((r) => (
              <li key={r.id} className={r.natural}>
                <strong className="total">{r.total}</strong>
                <div>
                  <span className="who">{r.who}</span> {r.label} {r.visibility === 'dm' && <DmTag />}
                  <small>{[r.expr, nat(r)].filter(Boolean).join(', ')}</small>
                  <DiceList roll={r} />
                </div>
              </li>
            ))}
            {!rolls.length && <li className="none"><Icon name="die" /> Rolls by you and the party show up here.</li>}
          </ol>
        </aside>
      )}
    </>
  )
}
