import { Fragment } from 'react'
import { damageExpr } from '../lib/ddb'
import { d20, signed } from '../lib/dice'
import { GROUPS, monsterInitiative, monsterLine, monsterProf, monsterSave } from '../lib/monsters'
import { rollFor } from '../lib/roller'
import { ABILITIES, mod } from '../lib/rules'
import type { MonsterAction, MonsterStats } from '../lib/types'
import { Markdown } from './ui'

/** Rolls for a monster the players haven't been shown stay with the DM. */
export function StatBlock({ name, stats: s, hidden }: { name: string; stats: MonsterStats; hidden: boolean }) {
  const roll = (label: string, expr: string, text: string, crit = false) => (
    <button type="button" className={`roll ${crit ? 'crit' : ''}`} aria-label={`Roll ${label}${crit ? ' critical' : ''}, ${text}`} onClick={() => rollFor(name, label, expr, crit, hidden)}>{text}</button>
  )
  const lines = [['Speed', s.speed], ['Skills', s.skills], ['Defenses', s.defenses], ['Senses', s.senses], ['Languages', s.languages], ['Gear', s.gear]].filter(([, v]) => v)
  return (
    <section className="statblock" aria-label={`Stat block of ${name}`}>
      <p className="meta">{monsterLine(s)}</p>
      <div className="stat-line">
        <span>Armor class <b>{s.ac}</b></span>
        <span>Hit points <b>{s.hp}</b> {damageExpr(s.hpDice) && roll('Hit points', damageExpr(s.hpDice), s.hpDice)}</span>
        <span>Challenge <b>{s.cr}</b></span>
        <span>Proficiency <b>{signed(monsterProf(s))}</b></span>
        <span>Initiative {roll('Initiative', d20(monsterInitiative(s)), signed(monsterInitiative(s)))}</span>
      </div>
      <table className="scores">
        <thead><tr><th scope="col">Ability</th><th scope="col">Score</th><th scope="col">Check</th><th scope="col">Save</th></tr></thead>
        <tbody>
          {ABILITIES.map(({ key, name: ability }) => (
            <tr key={key}>
              <th scope="row">{ability}</th>
              <td>{s.abilities[key]}</td>
              <td>{roll(`${ability} check`, d20(mod(s.abilities[key])), signed(mod(s.abilities[key])))}</td>
              <td>{roll(`${ability} save`, d20(monsterSave(s, key)), signed(monsterSave(s, key)))}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {lines.length > 0 && <dl>{lines.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
      {(Object.keys(GROUPS) as MonsterAction['group'][]).map((g) => {
        const list = s.actions.filter((a) => a.group === g)
        return list.length > 0 && (
          <div key={g}>
            <h3>{GROUPS[g]}</h3>
            {list.map((a) => {
              // "1d8+2 slashing plus 2d6 fire" gets a button for each kind.
              const parts = a.damage.split(/\s+plus\s+/i).filter(Boolean)
              return (
                <div key={a.id} className="deed">
                  <strong>{a.name || 'Unnamed'}</strong>
                  {a.text && <Markdown text={a.text} />}
                  {(a.hit !== 0 || a.damage) && (
                    <div className="row">
                      {a.hit !== 0 && roll(`${a.name} attack`, d20(a.hit), `${signed(a.hit)} to hit`)}
                      {parts.map((part, i) => {
                        const dice = damageExpr(part)
                        return <Fragment key={i}>{dice ? roll(`${a.name} damage`, dice, part) : <span>{part}</span>}{dice && a.hit !== 0 && roll(`${a.name} damage`, dice, 'Crit', true)}</Fragment>
                      })}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )
      })}
    </section>
  )
}
