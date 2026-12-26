import { initializeApp } from 'firebase/app'
import {
  connectAuthEmulator, createUserWithEmailAndPassword, getAuth, GoogleAuthProvider, onAuthStateChanged,
  sendPasswordResetEmail, signInWithEmailAndPassword, signInWithPopup, signOut, type User as Account,
} from 'firebase/auth'
import {
  Bytes, collection, connectFirestoreEmulator, deleteDoc, doc, getDoc, getDocs, initializeFirestore, onSnapshot,
  query, setDoc, where, writeBatch, type DocumentData, type Query,
} from 'firebase/firestore'
import { NAMES, type Backend, type Change } from './backend'
import { newId } from './rules'
import type { CollectionName, Doc, User, Visibility } from './types'

/** These values identify the project and are public by design. firestore.rules protects the data. */
const app = initializeApp({
  apiKey: 'AIzaSyCDPDCfVful6kOOIetZO4WJ2OjqeSnXcsA',
  authDomain: 'dndsite-622f9.firebaseapp.com',
  projectId: 'dndsite-622f9',
  storageBucket: 'dndsite-622f9.firebasestorage.app',
  messagingSenderId: '374275537208',
  appId: '1:374275537208:web:b40f5acfc571469b78a9cd',
})
const auth = getAuth(app)
const db = initializeFirestore(app, { ignoreUndefinedProperties: true })
if (import.meta.env.VITE_EMULATOR) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
}

const ROOT = 'campaigns/main'
const at = (c: string, id: string) => doc(db, `${ROOT}/${c}/${id}`)
const CHUNK = 900_000
/** Firestore accepts 500 writes in one batch. */
const BATCH = 400

// Accounts

export type { Account }
export const watchAccount = (cb: (a: Account | null) => void) => onAuthStateChanged(auth, cb)
export const google = () => signInWithPopup(auth, new GoogleAuthProvider())
export const signIn = (email: string, password: string) => signInWithEmailAndPassword(auth, email, password)
export const signUp = (email: string, password: string) => createUserWithEmailAndPassword(auth, email, password)
export const resetPassword = (email: string) => sendPasswordResetEmail(auth, email)
export const leave = () => signOut(auth)

export type Membership = 'member' | 'unclaimed' | 'outsider'
export async function membership(uid: string): Promise<Membership> {
  if ((await getDoc(at('users', uid))).exists()) return 'member'
  return (await getDoc(doc(db, ROOT))).exists() ? 'outsider' : 'unclaimed'
}

export const getRole = async (uid: string) => (await getDoc(at('users', uid))).data()?.role as User['role'] | undefined

const profile = (uid: string, name: string, role: User['role']) =>
  ({ id: uid, name: name.trim() || (role === 'dm' ? 'DM' : 'Player'), role, visibility: 'party', open: true, by: uid, updated: Date.now() })

/** Makes this account the DM of a site that has none yet. */
export async function claim(uid: string, name: string, campaign: string) {
  const batch = writeBatch(db)
  batch.set(doc(db, ROOT), { owner: uid })
  batch.set(at('users', uid), profile(uid, name, 'dm'))
  await batch.commit()
  await setDoc(at('campaign', 'main'), {
    id: 'main', name: campaign.trim() || 'Untitled campaign', tagline: '', nextSession: '', activeBattle: '',
    visibility: 'party', open: true, by: uid, updated: Date.now(),
  })
}
export const join = (uid: string, name: string, invite: string) => setDoc(at('users', uid), { ...profile(uid, name, 'player'), invite })

/** The working invite code. A fresh one makes every earlier link stop working. */
export async function inviteCode(fresh = false): Promise<string> {
  const old = await getDocs(collection(db, `${ROOT}/invites`))
  if (!fresh && !old.empty) return old.docs[0].id
  const code = newId() + newId()
  const batch = writeBatch(db)
  old.docs.forEach((d) => batch.delete(d.ref))
  batch.set(at('invites', code), { created: Date.now() })
  await batch.commit()
  return code
}

/** Plain-language text for sign-in and database errors. */
export function explain(e: unknown): string {
  const code = (e as { code?: string })?.code ?? ''
  const known: Record<string, string> = {
    'auth/invalid-credential': 'That email and password don\'t match an account.',
    'auth/invalid-email': 'That email address isn\'t complete.',
    'auth/email-already-in-use': 'There is already an account with that email. Sign in instead.',
    'auth/weak-password': 'Use at least 6 characters for the password.',
    'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups for this site and try again.',
    'auth/too-many-requests': 'Too many tries. Wait a few minutes, then try again.',
    'auth/network-request-failed': 'No connection. Check your internet and try again.',
    'auth/operation-not-allowed': 'This way of signing in isn\'t switched on yet. The DM can enable it in Firebase.',
    'auth/configuration-not-found': 'Sign-in isn\'t switched on yet. The DM can enable it in Firebase.',
    'auth/unauthorized-domain': 'This web address isn\'t allowed to sign people in yet. The DM can add it in Firebase, under Authentication settings.',
    'permission-denied': 'The database refused this. If you are the DM, check that the site\'s rules are published in Firebase.',
    'not-found': 'The database doesn\'t exist yet. The DM can create it in Firebase.',
    unavailable: 'The database can\'t be reached. Check your internet and try again.',
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return ''
  return known[code] ?? 'Something went wrong. Try again.'
}

// Data

/** Collections where a player also sees their own documents that aren't shared. */
const OWNED: Partial<Record<CollectionName, string>> = { notes: 'by', markers: 'by', characters: 'ownerId' }
const PARENT: Partial<Record<CollectionName, { c: CollectionName; key: string }>> = {
  markers: { c: 'maps', key: 'mapId' },
  tokens: { c: 'battles', key: 'battleId' },
}

export class CloudBackend implements Backend {
  private docs = new Map<string, Doc>()
  private remote: (changes: Change[]) => void = () => {}
  private lost: () => void = () => {}
  private pictures = new Map<string, Blob>()

  constructor(readonly uid: string, private dm: boolean) {}

  /** Calls back when access ends, for example when the DM removes this player. */
  onLost(cb: () => void) {
    this.lost = cb
  }
  onRemote(cb: (changes: Change[]) => void) {
    this.remote = cb
  }

  async load(): Promise<Change[]> {
    let ready = false
    const first: Promise<void>[] = []
    for (const c of NAMES) {
      const all = collection(db, `${ROOT}/${c}`)
      const queries: Query[] = []
      if (this.dm) queries.push(all)
      else if (c === 'users' || c === 'campaign') queries.push(all)
      else if (c !== 'secrets') {
        queries.push(query(all, where('open', '==', true)))
        const own = OWNED[c]
        if (own) queries.push(query(all, where(own, '==', this.uid)))
      }
      // A document can match both queries; it is gone only when neither has it.
      const seen = queries.map(() => new Set<string>())
      queries.forEach((q, i) =>
        first.push(new Promise((resolve, reject) => {
          onSnapshot(q, (snap) => {
            const changes: Change[] = []
            for (const { type, doc: d } of snap.docChanges()) {
              if (type === 'removed') {
                seen[i].delete(d.id)
                if (seen.some((s) => s.has(d.id))) continue
                this.docs.delete(`${c}/${d.id}`)
                changes.push({ c, id: d.id, doc: null })
              } else {
                seen[i].add(d.id)
                const { open: _, ...data } = d.data() as DocumentData
                this.docs.set(`${c}/${d.id}`, data as Doc)
                changes.push({ c, id: d.id, doc: data as Change['doc'] })
              }
            }
            if (ready && changes.length) this.remote(changes)
            resolve()
          }, (e) => {
            reject(e)
            if (ready) this.lost()
          })
        })))
    }
    await Promise.all(first)
    ready = true
    return [...this.docs].map(([key, d]) => {
      const [c, id] = key.split('/') as [CollectionName, string]
      return { c, id, doc: d as Change['doc'] }
    })
  }

  /** Whether players may see a document, counting the map it belongs to. */
  private open(c: CollectionName, d: Doc, next: Map<string, Doc | null>): boolean {
    if (c === 'secrets' || d.visibility !== 'party') return false
    const parent = PARENT[c]
    if (!parent) return true
    const key = `${parent.c}/${(d as unknown as Record<string, string>)[parent.key]}`
    const p = next.has(key) ? next.get(key) : this.docs.get(key)
    return (p?.visibility as Visibility | undefined) === 'party'
  }

  async write(changes: Change[]) {
    const next = new Map(changes.map((ch) => [`${ch.c}/${ch.id}`, ch.doc as Doc | null]))
    const jobs: ((b: ReturnType<typeof writeBatch>) => void)[] = []
    for (const { c, id, doc: d, patch } of changes) {
      const ref = at(c, id)
      if (!d) jobs.push((b) => b.delete(ref))
      else if (patch) {
        // Saving only what changed lets two people edit one character at once.
        const extra = 'visibility' in patch || (PARENT[c] && PARENT[c].key in patch) ? { open: this.open(c, d, next) } : {}
        jobs.push((b) => b.update(ref, { ...patch, ...extra }))
      } else jobs.push((b) => b.set(ref, { ...d, open: this.open(c, d, next) }))

      // Hiding or sharing a map does the same for everything on it.
      const before = this.docs.get(`${c}/${id}`)
      if (this.dm && d && (c === 'maps' || c === 'battles') && before && before.visibility !== d.visibility) {
        const child = c === 'maps' ? 'markers' : 'tokens'
        const key = PARENT[child]!.key
        for (const [k, kid] of this.docs) {
          if (!k.startsWith(`${child}/`) || (kid as unknown as Record<string, string>)[key] !== id || next.has(k)) continue
          jobs.push((b) => b.update(at(child, kid.id), { open: this.open(child, kid, next) }))
        }
      }
    }
    for (let i = 0; i < jobs.length; i += BATCH) {
      const batch = writeBatch(db)
      jobs.slice(i, i + BATCH).forEach((job) => job(batch))
      await batch.commit()
    }
  }

  async putImage(id: string, blob: Blob) {
    const bytes = new Uint8Array(await blob.arrayBuffer())
    const count = Math.ceil(bytes.length / CHUNK)
    await setDoc(at('images', id), { by: this.uid, type: blob.type, chunks: count })
    for (let n = 0; n < count; n++) {
      await setDoc(doc(db, `${ROOT}/images/${id}/chunks/${n}`), { data: Bytes.fromUint8Array(bytes.subarray(n * CHUNK, (n + 1) * CHUNK)) })
    }
    this.pictures.set(id, blob)
  }

  async getImage(id: string): Promise<Blob | null> {
    const known = this.pictures.get(id)
    if (known) return known
    const info = (await getDoc(at('images', id))).data()
    if (!info) return null
    const parts = await Promise.all(Array.from({ length: info.chunks as number }, (_, n) => getDoc(doc(db, `${ROOT}/images/${id}/chunks/${n}`))))
    if (parts.some((p) => !p.exists())) return null
    const blob = new Blob(parts.map((p) => (p.data()!.data as Bytes).toUint8Array() as BlobPart), { type: info.type as string })
    this.pictures.set(id, blob)
    return blob
  }

  async listImages() {
    return (await getDocs(collection(db, `${ROOT}/images`))).docs.map((d) => d.id)
  }

  async deleteImage(id: string) {
    this.pictures.delete(id)
    const info = (await getDoc(at('images', id))).data()
    if (!info) return
    // Pieces first: the rules look at the picture to see who may delete them.
    for (let n = 0; n < info.chunks; n++) await deleteDoc(doc(db, `${ROOT}/images/${id}/chunks/${n}`))
    await deleteDoc(at('images', id))
  }
}
