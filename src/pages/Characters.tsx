import { useState } from 'react'
import { Icon } from '../components/Icon'
import { Avatar, Dialog, Empty, Field, FileButton } from '../components/ui'
import { characterFromFields, readPdf, summary, type ImportResult } from '../lib/ddb'
import { blankCharacter, newId, passive } from '../lib/rules'
import { go } from '../lib/router'
import { put, useStore, visible } from '../lib/store'
import { Sheet } from './Sheet'

export function Characters({ id }: { id: string }) {
  const { me } = useStore()
  const [importing, setImporting] = useState(false)
  const all = visible('characters')
  if (id) {
    const c = all.find((x) => x.id === id)
    return c ? <Sheet key={c.id} c={c} /> : <div className="page"><Empty title="This character isn't available"><a className="btn" href="#characters">All characters</a></Empty></div>
  }
  const create = () => {
    const c = blankCharacter(newId(), me.id)
    put('characters', c)
    go('character', c.id)
  }
  return (
    <div className="page">
      <header className="page-head">
        <h1>Characters</h1>
        <div className="row">
          <button type="button" className="btn" onClick={() => setImporting(true)}><Icon name="upload" size={18} /> Import from D&amp;D Beyond</button>
          <button type="button" className="btn primary" onClick={create}><Icon name="plus" size={18} /> New character</button>
        </div>
      </header>
      <ul className="roster">
        {all.map((c) => (
          <li key={c.id}>
            <a href={`#character-${c.id}`} style={{ '--pc': c.color } as React.CSSProperties}>
              <Avatar name={c.name} color={c.color} image={c.portrait} crop={c.crop} size={84} />
              <div>
                <h2>{c.name}</h2>
                <p>Level {c.level} {c.species} {c.className}</p>
                <dl>
                  <div><dt>Armor</dt><dd>{c.ac}</dd></div>
                  <div><dt>Hit points</dt><dd>{c.hp} / {c.maxHp}</dd></div>
                  <div><dt>Passive perception</dt><dd>{passive(c, 'Perception')}</dd></div>
                </dl>
              </div>
            </a>
          </li>
        ))}
      </ul>
      {!all.length && <Empty title="No characters yet"><p>Start a new sheet, or import one from D&amp;D Beyond.</p></Empty>}
      {importing && <ImportDialog onClose={() => setImporting(false)} />}
    </div>
  )
}

function ImportDialog({ onClose }: { onClose: () => void }) {
  const { me } = useStore()
  const players = visible('users').filter((u) => u.role === 'player')
  const mine = visible('characters')
  const [owner, setOwner] = useState(me.role === 'dm' ? players[0]?.id ?? me.id : me.id)
  const [replace, setReplace] = useState('')
  const [result, setResult] = useState<ImportResult | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const replaceable = mine.filter((c) => me.role === 'dm' || c.ownerId === me.id)

  const read = async (file: File) => {
    setBusy(true)
    setError('')
    setResult(null)
    try {
      setResult(characterFromFields(await readPdf(file), owner))
    } catch (e) {
      setError(e instanceof Error && e.message.includes('D&D Beyond') ? e.message : "That file couldn't be read as a PDF.")
    } finally {
      setBusy(false)
    }
  }
  const save = () => {
    if (!result) return
    const old = mine.find((c) => c.id === replace)
    const c = old ? { ...result.character, id: old.id, by: old.by, ownerId: old.ownerId, portrait: old.portrait, ...(old.crop && { crop: old.crop }), color: old.color } : { ...result.character, ownerId: owner }
    put('characters', c)
    go('character', c.id)
  }
  return (
    <Dialog title="Import from D&D Beyond" onClose={onClose}>
      <ol className="steps">
        <li>Open the character on D&amp;D Beyond.</li>
        <li>Choose Export to PDF and save the file.</li>
        <li>Choose that file here. It is read in your browser.</li>
      </ol>
      <div className="form">
        {me.role === 'dm' && !replace && (
          <Field label="Played by" wide>{(f) => <select id={f} value={owner} onChange={(e) => setOwner(e.target.value)}>{players.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}<option value={me.id}>{me.name} (you)</option></select>}</Field>
        )}
        {replaceable.length > 0 && (
          <Field label="Add as" wide>{(f) => <select id={f} value={replace} onChange={(e) => setReplace(e.target.value)}><option value="">A new character</option>{replaceable.map((c) => <option key={c.id} value={c.id}>Replace {c.name}</option>)}</select>}</Field>
        )}
      </div>
      <FileButton label={busy ? 'Reading…' : result ? 'Choose another PDF' : 'Choose PDF'} accept="application/pdf,.pdf" onFile={read} className={result ? 'btn' : 'btn primary'} />
      {error && <p className="error" role="alert">{error}</p>}
      {result && (
        <div className="import-result">
          <p>{summary(result.character)}</p>
          {result.missing.length > 0 && <p className="hint">Not found in the PDF, so check these on the sheet: {result.missing.join(', ').toLowerCase()}.</p>}
          <button type="button" className="btn primary" onClick={save}>{replace ? 'Replace character' : 'Add character'}</button>
        </div>
      )}
    </Dialog>
  )
}
