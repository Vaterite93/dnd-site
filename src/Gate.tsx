import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { App } from './App'
import { Lighthouse } from './components/Lighthouse'
import { Field } from './components/ui'
import type { Account, Membership } from './lib/firebase'
import { go, parseHash, useRoute } from './lib/router'
import { start, startCloud } from './lib/store'

type Cloud = typeof import('./lib/firebase')

/** Previews can't reach the database, so they are built to show the sample only. */
const SAMPLE_ONLY = Boolean(import.meta.env.VITE_SAMPLE_ONLY)
const wantsSample = () => {
  try {
    return sessionStorage.getItem('dnd-sample') === '1'
  } catch {
    return false
  }
}
export function openSample(on: boolean) {
  try {
    if (on) sessionStorage.setItem('dnd-sample', '1')
    else sessionStorage.removeItem('dnd-sample')
    sessionStorage.removeItem('dnd-user')
  } catch {
    // Without storage the page simply opens the sign-in screen again.
  }
  location.hash = 'home'
  location.reload()
}

export function Gate() {
  const [ready, setReady] = useState(false)
  const [cloud, setCloud] = useState<Cloud | null>(null)
  const [failed, setFailed] = useState(false)
  const sample = SAMPLE_ONLY || wantsSample()
  useEffect(() => {
    if (sample) start().then(() => setReady(true))
    else import('./lib/firebase').then(setCloud, () => setFailed(true))
  }, [sample])
  if (ready) return <App />
  if (failed) return <Front title="Can't load the site"><p>Check your internet connection, then reload the page.</p></Front>
  return cloud ? <Door cloud={cloud} /> : <Front title="Opening the campaign" />
}

function Front({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="front">
      <Lighthouse />
      <main>
        <h1>{title}</h1>
        {children}
      </main>
    </div>
  )
}

type Step = 'wait' | 'signed-out' | Membership | 'open' | 'error'

function Door({ cloud }: { cloud: Cloud }) {
  const [account, setAccount] = useState<Account | null>(null)
  const [step, setStep] = useState<Step>('wait')
  const [error, setError] = useState('')

  const enter = useCallback(async (who: Account) => {
    setStep('wait')
    try {
      const m = await cloud.membership(who.uid)
      if (m !== 'member') return setStep(m)
      const data = new cloud.CloudBackend(who.uid, (await cloud.getRole(who.uid)) === 'dm')
      data.onLost(() => location.reload())
      await startCloud(data)
      if (parseHash(location.hash).page === 'join') go('home')
      setStep('open')
    } catch (e) {
      setError(cloud.explain(e))
      setStep('error')
    }
  }, [cloud])

  useEffect(() => {
    let current: string | undefined
    return cloud.watchAccount((a) => {
      // Signing out, or switching account, must not leave the last person's data on screen.
      if (current && a?.uid !== current) return location.reload()
      current = a?.uid
      setAccount(a)
      if (a) enter(a)
      else setStep('signed-out')
    })
  }, [cloud, enter])

  if (step === 'open') return <App />
  if (step === 'wait') return <Front title="Opening the campaign" />
  if (step === 'signed-out' || !account) return <SignIn cloud={cloud} />
  const who = (
    <p className="hint">
      Signed in as {account.email}. <button type="button" className="link" onClick={() => cloud.leave()}>Use another account</button>
    </p>
  )
  if (step === 'error')
    return (
      <Front title="The campaign didn't open">
        <p role="alert">{error}</p>
        <button type="button" className="btn primary" onClick={() => enter(account)}>Try again</button>
        {who}
        <SampleLink />
      </Front>
    )
  return <Enter cloud={cloud} account={account} claim={step === 'unclaimed'} onDone={() => enter(account)}>{who}</Enter>
}

const SampleLink = () => (
  <button type="button" className="link" onClick={() => openSample(true)}>Look around a sample campaign instead</button>
)

function SignIn({ cloud }: { cloud: Cloud }) {
  const invited = useRoute().page === 'join'
  const [mode, setMode] = useState<'in' | 'up'>(invited ? 'up' : 'in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const run = async (job: () => Promise<unknown>, done = '') => {
    setBusy(true)
    setMessage('')
    try {
      await job()
      setMessage(done)
    } catch (e) {
      setMessage(cloud.explain(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Front title={invited ? 'You are invited to play' : 'Sign in to your campaign'}>
      {invited && <p>Sign in or create an account to join the table.</p>}
      <button type="button" className="btn primary" disabled={busy} onClick={() => run(cloud.google)}>Continue with Google</button>
      <form className="form" onSubmit={(e) => { e.preventDefault(); run(() => (mode === 'in' ? cloud.signIn(email, password) : cloud.signUp(email, password))) }}>
        <Field label="Email" wide>{(f) => <input id={f} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
        <Field label="Password" wide>{(f) => <input id={f} type="password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} minLength={6} required value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>
        <button className="btn wide" disabled={busy}>{mode === 'in' ? 'Sign in with email' : 'Create account'}</button>
      </form>
      {message && <p role="alert">{message}</p>}
      <div className="row links">
        <button type="button" className="link" onClick={() => setMode(mode === 'in' ? 'up' : 'in')}>{mode === 'in' ? 'Create an account' : 'I have an account'}</button>
        {mode === 'in' && <button type="button" className="link" disabled={!email || busy} onClick={() => run(() => cloud.resetPassword(email), 'If that email has an account, a reset link is on its way.')}>Forgot password</button>}
        <SampleLink />
      </div>
    </Front>
  )
}

/** First visit: become the DM of a new site, or join with an invite. */
function Enter({ cloud, account, claim, onDone, children }: { cloud: Cloud; account: Account; claim: boolean; onDone: () => void; children: ReactNode }) {
  const route = useRoute()
  const [name, setName] = useState(account.displayName ?? '')
  const [campaign, setCampaign] = useState('')
  const [code, setCode] = useState(route.page === 'join' ? route.id : '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async () => {
    setBusy(true)
    setError('')
    try {
      // People may paste the whole link.
      if (claim) await cloud.claim(account.uid, name, campaign)
      else await cloud.join(account.uid, name, code.trim().replace(/^.*#join-/, ''))
      onDone()
    } catch (e) {
      const denied = (e as { code?: string }).code === 'permission-denied'
      setError(denied && !claim ? 'That invite doesn\'t work. Ask your DM for a new link.' : cloud.explain(e))
      setBusy(false)
    }
  }
  return (
    <Front title={claim ? 'Set up your campaign' : 'Join the table'}>
      <p>{claim ? 'Nobody runs this site yet. Whoever sets it up becomes the DM.' : 'Your DM can send you an invite link.'}</p>
      <form className="form" onSubmit={(e) => { e.preventDefault(); submit() }}>
        {claim && <Field label="Campaign name" wide>{(f) => <input id={f} type="text" required value={campaign} onChange={(e) => setCampaign(e.target.value)} />}</Field>}
        <Field label="Your name at the table" wide>{(f) => <input id={f} type="text" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
        {!claim && <Field label="Invite link or code" wide>{(f) => <input id={f} type="text" required value={code} onChange={(e) => setCode(e.target.value)} />}</Field>}
        <button className="btn primary wide" disabled={busy}>{claim ? 'Become the DM' : 'Join'}</button>
      </form>
      {error && <p role="alert">{error}</p>}
      {children}
    </Front>
  )
}
