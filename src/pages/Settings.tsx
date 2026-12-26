import { useCallback, useEffect, useState } from 'react'
import { Icon } from '../components/Icon'
import { DeleteButton, Field, FileButton, TextInput } from '../components/ui'
import { newId } from '../lib/rules'
import { exportBackup, get, importBackup, put, remove, resetToSample, startEmpty, update, useStore, visible } from '../lib/store'

export function SettingsPage() {
  const { me, cloud } = useStore()
  const [message, setMessage] = useState('')
  const [asked, setAsked] = useState<'' | 'empty' | 'sample'>('')
  const c = get('campaign', 'main')
  const players = visible('users').filter((u) => u.role === 'player')
  if (me.role !== 'dm' || !c) return <div className="page"><h1>Settings</h1><p>Only the DM can change the campaign settings.</p></div>

  const removePlayer = async (id: string) => {
    remove('users', id)
    // Otherwise the link they joined with would let them straight back in.
    if (cloud) await (await import('../lib/firebase')).inviteCode(true).catch(() => {})
    if (cloud) dispatchEvent(new Event('invite-changed'))
  }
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
        {cloud && <Invite />}
        <ul className="rows">
          {players.map((p) => (
            <li key={p.id}><TextInput label="Player name" value={p.name} onSave={(name) => update('users', p.id, { name: name.trim() || 'Player' })} /><DeleteButton what="player" onDelete={() => removePlayer(p.id)} /></li>
          ))}
        </ul>
        {cloud && !players.length && <p className="hint">Nobody has joined yet.</p>}
        {!cloud && (
          <>
            <button type="button" className="btn" onClick={() => put('users', { id: newId(), name: 'New player', role: 'player', visibility: 'party', by: 'dm', updated: 0 })}><Icon name="plus" size={18} /> Add player</button>
            <p className="hint">These are sample profiles without passwords.</p>
          </>
        )}
      </section>
      <section>
        <h2>Your data</h2>
        <p>{cloud ? 'Everything is saved in your shared database. Download a backup now and then to keep your own copy.' : 'This sample is saved in this browser only. Download a backup to keep a copy.'} The file includes your DM notes.</p>
        <div className="row">
          <button type="button" className="btn" onClick={download}>Download backup</button>
          <FileButton label="Restore backup" accept="application/json,.json" onFile={(f) => importBackup(f).then(() => setMessage('Backup restored.'), (e) => setMessage(e instanceof SyntaxError ? 'That file is not a campaign backup.' : e.message))} />
        </div>
        {asked ? (
          <div className="row">
            <span>This replaces everything on the site{cloud ? ', for everyone. Your players stay' : ''}.</span>
            <button type="button" className="btn danger" onClick={() => { asked === 'empty' ? startEmpty() : resetToSample(); setAsked('') }}>{asked === 'empty' ? 'Clear everything' : 'Load the sample'}</button>
            <button type="button" className="btn quiet" onClick={() => setAsked('')}>Cancel</button>
          </div>
        ) : (
          <div className="row">
            <button type="button" className="btn quiet" onClick={() => setAsked('empty')}>Start an empty campaign</button>
            <button type="button" className="btn quiet" onClick={() => setAsked('sample')}>{cloud ? 'Fill with the sample campaign' : 'Go back to the sample'}</button>
          </div>
        )}
        {message && <p role="status">{message}</p>}
      </section>
    </div>
  )
}

/** The link players use to join, with a way to copy or replace it. */
function Invite() {
  const [code, setCode] = useState('')
  const [status, setStatus] = useState('')
  const load = useCallback((fresh = false) => {
    import('../lib/firebase').then((f) => f.inviteCode(fresh)).then((c) => {
      setCode(c)
      setStatus(fresh ? 'New link made. Earlier links no longer work.' : '')
    }, () => setStatus("The invite link couldn't be loaded. Reload the page to try again."))
  }, [])
  useEffect(() => {
    load()
    const again = () => load()
    addEventListener('invite-changed', again)
    return () => removeEventListener('invite-changed', again)
  }, [load])
  const link = code && `${location.origin}${location.pathname}#join-${code}`
  return (
    <div className="invite">
      <Field label="Invite link for your players">{(f) => <input id={f} type="text" readOnly value={link} onFocus={(e) => e.target.select()} />}</Field>
      <div className="row">
        <button type="button" className="btn primary" disabled={!link} onClick={() => navigator.clipboard.writeText(link).then(() => setStatus('Copied.'), () => setStatus('Select the link and copy it.'))}>Copy link</button>
        <button type="button" className="btn quiet" onClick={() => load(true)}>Make a new link</button>
      </div>
      {status && <p role="status">{status}</p>}
    </div>
  )
}
