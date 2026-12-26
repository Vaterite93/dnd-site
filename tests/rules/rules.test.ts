import { readFileSync } from 'node:fs'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'

let env: RulesTestEnvironment
const R = 'campaigns/main'
const as = (uid: string | null) => (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore()
const at = (uid: string | null, path: string) => doc(as(uid), `${R}/${path}`)
const base = (by: string, open = true) => ({ by, visibility: open ? 'party' : 'dm', open, updated: 1 })

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'rules-test', firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 } })
})
afterAll(() => env.cleanup())
beforeEach(async () => {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async (c) => {
    const put = (path: string, data: object) => setDoc(doc(c.firestore(), path), data)
    await put(R, { owner: 'dm' })
    await put(`${R}/users/dm`, { ...base('dm'), role: 'dm', name: 'DM' })
    for (const p of ['ann', 'bob']) await put(`${R}/users/${p}`, { ...base(p), role: 'player', name: p })
    await put(`${R}/invites/code`, { created: 1 })
    await put(`${R}/notes/shared`, base('dm'))
    await put(`${R}/notes/hidden`, base('dm', false))
    await put(`${R}/notes/anns`, base('ann'))
    await put(`${R}/secrets/shared`, { ...base('dm', false), body: 'secret' })
    await put(`${R}/maps/hidden`, base('dm', false))
    await put(`${R}/markers/onhidden`, { ...base('dm'), open: false, mapId: 'hidden' })
    await put(`${R}/characters/hero`, { ...base('dm'), ownerId: 'ann', hp: 5 })
    await put(`${R}/tokens/heroes`, { ...base('dm'), characterId: 'hero', col: 1 })
    await put(`${R}/tokens/monster`, { ...base('dm'), characterId: '', col: 1 })
    await put(`${R}/images/pic`, { by: 'dm', chunks: 1 })
  })
})

describe('joining', () => {
  const member = (role: string, extra = {}) => ({ ...base('eve'), role, name: 'Eve', ...extra })
  it('needs a working invite', async () => {
    await assertSucceeds(setDoc(at('eve', 'users/eve'), member('player', { invite: 'code' })))
    await env.withSecurityRulesDisabled((c) => deleteDoc(doc(c.firestore(), `${R}/users/eve`)))
    await assertFails(setDoc(at('eve', 'users/eve'), member('player', { invite: 'wrong' })))
    await assertFails(setDoc(at('eve', 'users/eve'), member('player')))
    await assertFails(setDoc(at('eve', 'users/other'), member('player', { invite: 'code' })))
  })
  it('gives nobody the DM role on a claimed site', async () => {
    await assertFails(setDoc(at('eve', 'users/eve'), member('dm')))
    await assertFails(setDoc(at('eve', 'users/eve'), member('dm', { invite: 'code' })))
    await assertFails(setDoc(doc(as('eve'), R), { owner: 'eve' }))
    await assertFails(updateDoc(at('ann', 'users/ann'), { role: 'dm' }))
  })
  it('lets the first person claim an empty site', async () => {
    await env.clearFirestore()
    const db = as('eve')
    const batch = writeBatch(db)
    batch.set(doc(db, R), { owner: 'eve' })
    batch.set(doc(db, `${R}/users/eve`), member('dm'))
    await assertSucceeds(batch.commit())
    await assertFails(setDoc(doc(as('bob'), R), { owner: 'bob' }))
  })
  it('shows outsiders nothing', async () => {
    for (const who of [null, 'eve'])
      for (const c of ['users', 'notes', 'characters', 'images', 'invites', 'campaign', 'rolls']) await assertFails(getDocs(collection(as(who), `${R}/${c}`)))
    await assertFails(getDoc(at('eve', 'images/pic')))
  })
})

describe('players', () => {
  it('cannot read anything meant for the DM', async () => {
    for (const p of ['secrets/shared', 'notes/hidden', 'maps/hidden', 'markers/onhidden', 'invites/code']) await assertFails(getDoc(at('ann', p)))
    for (const c of ['notes', 'markers', 'secrets', 'maps', 'images', 'invites']) await assertFails(getDocs(collection(as('ann'), `${R}/${c}`)))
  })
  it('can load what is shared', async () => {
    for (const c of ['notes', 'maps', 'markers', 'battles', 'tokens', 'characters', 'rolls']) await assertSucceeds(getDocs(query(collection(as('ann'), `${R}/${c}`), where('open', '==', true))))
    await assertSucceeds(getDocs(query(collection(as('ann'), `${R}/notes`), where('by', '==', 'ann'))))
    await assertSucceeds(getDocs(query(collection(as('ann'), `${R}/characters`), where('ownerId', '==', 'ann'))))
  })
  it('edit only their own character', async () => {
    await assertSucceeds(updateDoc(at('ann', 'characters/hero'), { hp: 3 }))
    await assertFails(updateDoc(at('ann', 'characters/hero'), { ownerId: 'bob' }))
    await assertFails(updateDoc(at('bob', 'characters/hero'), { hp: 0 }))
    await assertFails(deleteDoc(at('bob', 'characters/hero')))
    await assertSucceeds(setDoc(at('bob', 'characters/new'), { ...base('bob'), ownerId: 'bob' }))
    await assertFails(setDoc(at('bob', 'characters/forged'), { ...base('bob'), ownerId: 'ann' }))
  })
  it('move only their own token', async () => {
    await assertSucceeds(updateDoc(at('ann', 'tokens/heroes'), { col: 4, updated: 2 }))
    await assertFails(updateDoc(at('ann', 'tokens/heroes'), { size: 4 }))
    await assertFails(updateDoc(at('bob', 'tokens/heroes'), { col: 4 }))
    await assertFails(updateDoc(at('ann', 'tokens/monster'), { col: 4 }))
  })
  it('can delete their character together with its token', async () => {
    const db = as('ann')
    const batch = writeBatch(db)
    batch.delete(doc(db, `${R}/characters/hero`))
    batch.delete(doc(db, `${R}/tokens/heroes`))
    await assertSucceeds(batch.commit())
  })
  it('write only their own notes and rolls', async () => {
    await assertSucceeds(updateDoc(at('ann', 'notes/anns'), { body: 'x' }))
    await assertFails(updateDoc(at('bob', 'notes/anns'), { body: 'x' }))
    await assertFails(setDoc(at('bob', 'notes/fake'), base('dm')))
    await assertSucceeds(setDoc(at('ann', 'rolls/r'), base('ann')))
    await assertFails(updateDoc(at('ann', 'rolls/r'), { total: 20 }))
    await assertFails(setDoc(at('ann', 'campaign/main'), base('ann')))
    await assertFails(setDoc(at('ann', 'maps/m'), base('ann')))
  })
  it('add pictures but cannot replace the ones of others', async () => {
    await assertSucceeds(setDoc(at('ann', 'images/a'), { by: 'ann', chunks: 1 }))
    await assertSucceeds(setDoc(at('ann', 'images/a/chunks/0'), { data: 'x' }))
    await assertFails(setDoc(at('ann', 'images/pic/chunks/0'), { data: 'x' }))
    await assertFails(deleteDoc(at('ann', 'images/pic')))
  })
})

describe('the DM', () => {
  it('can do everything players cannot', async () => {
    for (const c of ['notes', 'secrets', 'markers', 'images', 'invites', 'users']) await assertSucceeds(getDocs(collection(as('dm'), `${R}/${c}`)))
    await assertSucceeds(updateDoc(at('dm', 'characters/hero'), { hp: 0 }))
    await assertSucceeds(deleteDoc(at('dm', 'users/bob')))
    await assertFails(deleteDoc(at('dm', 'users/dm')))
  })
})
