import { useSyncExternalStore } from 'react'

/** Routes look like #notes or #note-abc123, so they survive any static host. */
export interface Route {
  page: string
  id: string
}
export function parseHash(hash: string): Route {
  const [page, ...rest] = hash.replace(/^#/, '').split('-')
  return { page: page || 'home', id: rest.join('-') }
}
export function go(page: string, id = '') {
  location.hash = id ? `${page}-${id}` : page
}
export function useRoute(): Route {
  const hash = useSyncExternalStore(
    (l) => {
      addEventListener('hashchange', l)
      return () => removeEventListener('hashchange', l)
    },
    () => location.hash,
  )
  return parseHash(hash)
}
