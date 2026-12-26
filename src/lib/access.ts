import type { Character, CollectionName, Collections, Doc, Token, User } from './types'

type Lookup = <C extends CollectionName>(c: C, id: string) => Collections[C] | undefined

/**
 * The one place that decides who sees and edits what. In browser-only mode this
 * shapes the page; it does not protect the data. A server must enforce the same
 * rules before real secrets are shared with players.
 */
export function canSee(c: CollectionName, doc: Doc, me: User, get: Lookup): boolean {
  if (me.role === 'dm') return true
  if (c === 'secrets') return false
  if (doc.visibility === 'dm') return doc.by === me.id
  if (c === 'markers') return get('maps', (doc as Collections['markers']).mapId)?.visibility === 'party'
  if (c === 'tokens') return get('battles', (doc as Token).battleId)?.visibility === 'party'
  return true
}

export function canEdit(c: CollectionName, doc: Doc, me: User, get: Lookup): boolean {
  if (me.role === 'dm') return true
  if (c === 'characters') return (doc as Character).ownerId === me.id
  if (c === 'tokens') {
    const owner = get('characters', (doc as Token).characterId)?.ownerId
    return owner === me.id
  }
  if (c === 'notes' || c === 'markers') return doc.by === me.id
  return false
}
