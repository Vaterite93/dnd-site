import { useState } from 'react'
import { Icon } from '../components/Icon'
import { DeleteButton, Field, FileButton, TextInput } from '../components/ui'
import { newId } from '../lib/rules'
import { exportBackup, get, importBackup, put, remove, resetToSample, startEmpty, update, useStore, visible } from '../lib/store'

export function SettingsPage() {
  const { me } = useStore()
  const [message, setMessage] = useState('')
  const [asked, setAsked] = useState<'' | 'empty' | 'sample'>('')
  const c = get('campaign', 'main')
  const players = visible('users').filter((u) => u.role === 'player')
  if (me.role !== 'dm' || !c) return <div className="page"><h1>Settings</h1><p>Only the DM can change the campaign settings.</p></div>

  const download = async () => {
    try {
      const url = URL.createObjectURL(await exportBackup())
      const a = document.createElement('a')
      a.href = url
      a.download = `${c.name.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase()}-backup.json`
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
    } catch {
      setMessage("The backup couldn't be made.")
    }
  }
  return (
    <div className="page narrow">
      <h1>Settings</h1>
      <section className="form">
        <h2 className="wide">Campaign</h2>
        <Field label="Name" wide>{(f) => <TextInput id={f} value={c.name} onSave={(name) => update('campaign', 'main', { name: name.trim() || 'Untitled campaign' })} />}</Field>
        <Field label="Line under the name" wide>{(f) => <TextInput id={f} value={c.tagline} onSave={(tagline) => update('campaign', 'main', { tagline })} />}</Field>
        <Field label="Next session" wide>{(f) => <input id={f} type="datetime-local" value={c.nextSession} onChange={(e) => update('campaign', 'main', { nextSession: e.target.value })} />}</Field>
      </section>
      <section>
        <h2>Players</h2>
        <ul className="rows">
          {players.map((p) => (
            <li key={p.id}><TextInput label="Player name" value={p.name} onSave={(name) => update('users', p.id, { name: name.trim() || 'Player' })} /><DeleteButton what="player" onDelete={() => remove('users', p.id)} /></li>
          ))}
        </ul>
        <button type="button" className="btn" onClick={() => put('users', { id: newId(), name: 'New player', role: 'player', visibility: 'party', by: 'dm', updated: 0 })}><Icon name="plus" size={18} /> Add player</button>
        <p className="hint">These are preview profiles without passwords. Real logins come when the site is connected to its database.</p>
      </section>
      <section>
        <h2>Your data</h2>
        <p>Everything is saved in this browser only. Download a backup to keep a copy or move it to another computer. The file includes your DM notes.</p>
        <div className="row">
          <button type="button" className="btn" onClick={download}>Download backup</button>
          <FileButton label="Restore backup" accept="application/json,.json" onFile={(f) => importBackup(f).then(() => setMessage('Backup restored.'), (e) => setMessage(e instanceof SyntaxError ? 'That file is not a campaign backup.' : e.message))} />
        </div>
        {asked ? (
          <div className="row">
            <span>This replaces everything on the site.</span>
            <button type="button" className="btn danger" onClick={() => { asked === 'empty' ? startEmpty() : resetToSample(); setAsked('') }}>{asked === 'empty' ? 'Clear everything' : 'Load the sample'}</button>
            <button type="button" className="btn quiet" onClick={() => setAsked('')}>Cancel</button>
          </div>
        ) : (
          <div className="row">
            <button type="button" className="btn quiet" onClick={() => setAsked('empty')}>Start an empty campaign</button>
            <button type="button" className="btn quiet" onClick={() => setAsked('sample')}>Go back to the sample</button>
          </div>
        )}
        {message && <p role="status">{message}</p>}
      </section>
    </div>
  )
}
