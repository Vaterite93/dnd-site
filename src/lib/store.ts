import { useSyncExternalStore } from 'react'
import { canEdit, canSee } from './access'
import { seed } from './seed'
import type { CollectionName, Collections, User } from './types'

const NAMES: CollectionName[] = ['campaign', 'users', 'notes', 'secrets', 'maps', 'markers', 'battles', 'tokens', 'characters', 'rolls']
const MAX_ROLLS = 200

export interface Change {
  c: CollectionName
  id: string
  /** null means deleted. */
  doc: Collections[CollectionName] | null
}

/** Where data lives. Swap this for a hosted database to share it between devices. */
export interface Backend {
  load(): Promise<Change[] | null>
  /** `announce` tells other open windows about the change. */
  write(changes: Change[], announce?: boolean): Promise<void>
  putImage(id: string, blob: Blob): Promise<void>
  getImage(id: string): Promise<Blob | null>
  listImages(): Promise<string[]>
  /** Calls back when another window changes something. */
  onRemote(cb: (changes: Change[]) => void): void
}

class BrowserBackend implements Backend {
  private db: IDBDatabase | null = null
  private channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('dnd-site')
  private images = new Map<string, Blob>()

  private request<T>(store: string, mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    return new Promise((resolve, reject) => {
      const tx = this.db!.transaction(store, mode)
      const req = run(tx.objectStore(store))
      tx.oncomplete = () => resolve(req.result)
      tx.onerror = tx.onabort = () => reject(tx.error ?? new Error('Storage failed'))
    })
  }

  async load() {
    try {
      this.db = await new Promise<IDBDatabase>((resolve, reject) => {
        const req = indexedDB.open('dnd-site', 1)
        req.onupgradeneeded = () => {
          req.result.createObjectStore('docs')
          req.result.createObjectStore('images')
        }
        req.onsuccess = () => resolve(req.result)
        req.onerror = req.onblocked = () => reject(req.error)
      })
      const docs = await this.request<Change[]>('docs', 'readonly', (s) => s.getAll())
      return docs.length ? docs : null
    } catch {
      // Private windows and embedded previews can refuse storage: keep working in memory.
      this.db = null
      state.persistent = false
      return null
    }
  }

  async write(changes: Change[], announce = true) {
    if (announce) this.channel?.postMessage(changes)
    if (!this.db) return
    const tx = this.db.transaction('docs', 'readwrite')
    const store = tx.objectStore('docs')
    for (const ch of changes) {
      const key = `${ch.c}/${ch.id}`
      if (ch.doc) store.put(ch, key)
      else store.delete(key)
    }
    tx.commit()
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve()
      tx.onerror = tx.onabort = () => reject(tx.error ?? new Error('Storage failed'))
    })
  }

  async putImage(id: string, blob: Blob) {
    if (this.db) await this.request('images', 'readwrite', (s) => s.put(blob, id))
    else this.images.set(id, blob)
  }
  async getImage(id: string) {
    if (!this.db) return this.images.get(id) ?? null
    return (await this.request<Blob | undefined>('images', 'readonly', (s) => s.get(id))) ?? null
  }
  async listImages() {
    if (!this.db) return [...this.images.keys()]
    return (await this.request('images', 'readonly', (s) => s.getAllKeys())) as string[]
  }
  onRemote(cb: (changes: Change[]) => void) {
    this.channel?.addEventListener('message', (e) => cb(e.data as Change[]))
  }
}

type Data = { [C in CollectionName]: Map<string, Collections[C]> }
const emptyData = () => Object.fromEntries(NAMES.map((n) => [n, new Map()])) as unknown as Data

const state = { data: emptyData(), version: 0, persistent: true, error: '', userId: 'dm' }
const listeners = new Set<() => void>()
export const backend: Backend = new BrowserBackend()

function emit() {
  state.version++
  listeners.forEach((l) => l())
}

function apply(changes: Change[]) {
  for (const { c, id, doc } of changes) {
    const map = state.data[c] as Map<string, unknown>
    if (doc) map.set(id, doc)
    else map.delete(id)
  }
  emit()
}

function commit(changes: Change[], announce = true) {
  if (!changes.length) return
  apply(changes)
  backend.write(changes, announce).catch(() => {
    state.error = "Your last change couldn't be saved in this browser. Download a backup before you close the page."
    emit()
  })
}

function remember(key: string, value?: string): string | null {
  try {
    if (value !== undefined) sessionStorage.setItem(key, value)
    return sessionStorage.getItem(key)
  } catch {
    return value ?? null
  }
}

export async function start() {
  const saved = await backend.load()
  if (saved) apply(saved)
  // Not announced: a window that can't read storage must not overwrite the others.
  else commit(seed(), false)
  const id = remember('dnd-user')
  if (id && state.data.users.has(id)) state.userId = id
  backend.onRemote(apply)
  emit()
}

export const get = <C extends CollectionName>(c: C, id: string): Collections[C] | undefined => state.data[c].get(id)

export function me(): User {
  return state.data.users.get(state.userId) ?? { id: 'dm', name: 'DM', role: 'dm', visibility: 'party', by: 'dm', updated: 0 }
}
export function setMe(id: string) {
  state.userId = id
  remember('dnd-user', id)
  emit()
}

/** Everything in a collection that the current person may see. */
export function visible<C extends CollectionName>(c: C): Collections[C][] {
  const user = me()
  return [...state.data[c].values()].filter((d) => canSee(c, d, user, get))
}
export function editable<C extends CollectionName>(c: C, doc: Collections[C]): boolean {
  return canEdit(c, doc, me(), get)
}

export function put<C extends CollectionName>(c: C, doc: Collections[C]) {
  const changes: Change[] = [{ c, id: doc.id, doc: { ...doc, updated: Date.now() } }]
  if (c === 'rolls') {
    const old = [...state.data.rolls.values()].sort((a, b) => b.updated - a.updated).slice(MAX_ROLLS - 1)
    changes.push(...old.map((r) => ({ c, id: r.id, doc: null })))
  }
  commit(changes)
}

export function update<C extends CollectionName>(c: C, id: string, patch: Partial<Collections[C]>) {
  const current = get(c, id)
  if (current) put(c, { ...current, ...patch })
}

/** Saves DM-only details about another document, creating them when needed. */
export function putSecret(id: string, patch: { body?: string; hp?: number; maxHp?: number }) {
  put('secrets', { visibility: 'dm', by: 'dm', updated: 0, ...get('secrets', id), ...patch, id })
}

/** Deletes a document together with anything that only exists because of it. */
export function remove(c: CollectionName, id: string) {
  const gone: Change[] = [{ c, id, doc: null }]
  const drop = (name: CollectionName, ids: string[]) =>
    ids.forEach((x) => gone.push({ c: name, id: x, doc: null }, { c: 'secrets', id: x, doc: null }))
  gone.push({ c: 'secrets', id, doc: null })
  if (c === 'maps') drop('markers', [...state.data.markers.values()].filter((m) => m.mapId === id).map((m) => m.id))
  if (c === 'battles') drop('tokens', [...state.data.tokens.values()].filter((t) => t.battleId === id).map((t) => t.id))
  if (c === 'characters') drop('tokens', [...state.data.tokens.values()].filter((t) => t.characterId === id).map((t) => t.id))
  commit(gone.filter((g) => state.data[g.c].has(g.id)))
}

/** Re-renders the calling component whenever any data changes. */
export function useStore() {
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state.version,
  )
  return { me: me(), persistent: state.persistent, error: state.error }
}

const toDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result as string)
    r.onerror = () => reject(r.error)
    r.readAsDataURL(blob)
  })

export async function exportBackup(): Promise<Blob> {
  const docs = NAMES.flatMap((c) => [...state.data[c].values()].map((doc) => ({ c, id: doc.id, doc })))
  const images: Record<string, string> = {}
  for (const id of await backend.listImages()) {
    const blob = await backend.getImage(id)
    if (blob) images[id] = await toDataUrl(blob)
  }
  return new Blob([JSON.stringify({ format: 'dnd-site', version: 1, docs, images })], { type: 'application/json' })
}

/** Replaces everything with the contents of a backup file. */
export async function importBackup(file: Blob) {
  const raw = JSON.parse(await file.text())
  const ok =
    raw?.format === 'dnd-site' && Array.isArray(raw.docs) &&
    raw.docs.every((d: Change) => NAMES.includes(d?.c) && typeof d.id === 'string' && d.doc && d.doc.id === d.id)
  if (!ok || !raw.docs.some((d: Change) => d.c === 'campaign')) throw new Error('That file is not a campaign backup.')
  for (const [id, url] of Object.entries(raw.images ?? {})) {
    if (typeof url === 'string' && url.startsWith('data:image/')) await backend.putImage(id, dataUrlToBlob(url))
  }
  replaceAll(raw.docs)
}

function dataUrlToBlob(url: string): Blob {
  const [head, body] = url.split(',', 2)
  return new Blob([Uint8Array.from(atob(body), (ch) => ch.charCodeAt(0))], { type: head.slice(5).split(';')[0] })
}

function replaceAll(next: Change[]) {
  const keep = new Set(next.map((d) => `${d.c}/${d.id}`))
  const gone = NAMES.flatMap((c) => [...state.data[c].keys()].map((id) => ({ c, id, doc: null }))).filter((d) => !keep.has(`${d.c}/${d.id}`))
  commit([...gone, ...next])
}

export const resetToSample = () => replaceAll(seed())

/** Clears the sample campaign, keeping the DM profile, ready for real content. */
export function startEmpty() {
  const base = { visibility: 'party' as const, by: 'dm', updated: Date.now() }
  replaceAll([
    { c: 'campaign', id: 'main', doc: { ...base, id: 'main', name: 'Untitled campaign', tagline: '', nextSession: '', activeBattle: '' } },
    { c: 'users', id: 'dm', doc: { ...base, id: 'dm', name: 'DM', role: 'dm' } },
  ])
  setMe('dm')
}
