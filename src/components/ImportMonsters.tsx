import { useState } from 'react'
import { readMonsters, type FoundMonster } from '../lib/monster-import'
import { monsterLine } from '../lib/monsters'
import { newId } from '../lib/rules'
import { me, put, putSecret } from '../lib/store'
import { Dialog, Field, FileButton } from './ui'

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
const count = (n: number) => `${n} monster${n === 1 ? '' : 's'}`

/** Adds many monsters at once from pasted text or files, after showing what was found. */
export function ImportMonsters({ existing, onClose, onDone }: { existing: string[]; onClose: () => void; onDone: () => void }) {
  const [text, setText] = useState('')
  const [found, setFound] = useState<(FoundMonster & { chosen: boolean; twin: boolean })[] | null>(null)
  const [error, setError] = useState('')
  const show = (list: FoundMonster[]) => {
    if (!list.length) {
      setError('No stat blocks found. Each one needs a line like "Medium undead, neutral evil" with an armor class below it.')
      return
    }
    setError('')
    setFound(list.map((f, i) => {
      const twin = existing.some((t) => same(t, f.title)) || list.slice(0, i).some((x) => same(x.title, f.title))
      return { ...f, twin, chosen: !twin }
    }))
  }
  const read = async (sources: () => Promise<[string, string][]>) => {
    try {
      const lists = await Promise.all((await sources()).map(([t, name]) => readMonsters(t, name)))
      show(lists.flat())
    } catch {
      setError("That couldn't be read. Check your connection, or try pasting the text instead.")
    }
  }
  const chosen = found?.filter((f) => f.chosen) ?? []
  const add = () => {
    for (const f of chosen) {
      const id = newId()
      put('notes', { id, by: me().id, updated: 0, visibility: 'dm', kind: 'monster', title: f.title, number: 0, date: '', body: '' })
      putSecret(id, { stats: f.stats, ...(f.notes && { body: f.notes }) })
    }
    onDone()
  }
  return (
    <Dialog title="Import monsters" onClose={onClose}>
      {found ? (
        <>
          <p className="hint">Found {count(found.length)}. They start hidden from players, and you can edit each one afterwards.</p>
          <ul className="found">
            {found.map((f, i) => (
              <li key={i}>
                <label className="check">
                  <input type="checkbox" checked={f.chosen} onChange={(e) => setFound(found.map((x, j) => (j === i ? { ...x, chosen: e.target.checked } : x)))} />
                  <span>
                    <strong>{f.title}</strong>
                    <span className="meta">{monsterLine(f.stats)}. Challenge {f.stats.cr}, armor class {f.stats.ac}, {f.stats.hp} hit points, {f.stats.actions.length} traits and actions.</span>
                    {f.twin && <span className="warn">There is already a monster with this name.</span>}
                    {f.problems.map((p) => <span key={p} className="warn">{p}.</span>)}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <div className="row">
            <button type="button" className="btn primary" disabled={!chosen.length} onClick={add}>Add {count(chosen.length)}</button>
            <button type="button" className="btn" onClick={() => setFound(null)}>Back</button>
          </div>
        </>
      ) : (
        <>
          <p className="hint">Paste one or more stat blocks, or choose files. Text, Markdown, JSON and Obsidian stat blocks work. They are read in your browser.</p>
          <div className="form">
            <Field label="Stat blocks" wide>{(f) => <textarea id={f} rows={10} value={text} onChange={(e) => setText(e.target.value)} />}</Field>
          </div>
          {error && <p className="error" role="alert">{error}</p>}
          <div className="row">
            <button type="button" className="btn primary" disabled={!text.trim()} onClick={() => read(async () => [[text, '']])}>Read text</button>
            <FileButton label="Choose files" accept=".md,.markdown,.txt,.json,.yaml,.yml" onFiles={(files) => read(() => Promise.all(files.map(async (f): Promise<[string, string]> => [await f.text(), f.name])))} />
          </div>
        </>
      )}
    </Dialog>
  )
}
