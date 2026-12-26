import type { CollectionName, Collections } from './types'

export const NAMES: CollectionName[] = ['campaign', 'users', 'notes', 'secrets', 'maps', 'markers', 'battles', 'tokens', 'characters', 'rolls']

export interface Change {
  c: CollectionName
  id: string
  /** The whole document after the change; null means deleted. */
  doc: Collections[CollectionName] | null
  /** Only the fields that changed, when known. */
  patch?: object
}

/** Where data lives: this browser, or the shared database. */
export interface Backend {
  load(): Promise<Change[] | null>
  /** `announce` tells other open windows about the change. */
  write(changes: Change[], announce?: boolean): Promise<void>
  putImage(id: string, blob: Blob): Promise<void>
  getImage(id: string): Promise<Blob | null>
  listImages(): Promise<string[]>
  deleteImage(id: string): Promise<void>
  /** Calls back when someone else changes something. */
  onRemote(cb: (changes: Change[]) => void): void
}
