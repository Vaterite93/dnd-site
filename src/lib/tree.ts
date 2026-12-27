import type { Note } from './types'

export interface NoteTree {
  /** Notes to show at the top level: those without a main note in the list. */
  roots: Note[]
  children: (id: string) => Note[]
}

const order = (a: Note, b: Note) => a.number - b.number || a.title.localeCompare(b.title, undefined, { numeric: true })

/** Groups subnotes under their main note. A note whose main note isn't in the list goes to the top level. */
export function noteTree(notes: Note[]): NoteTree {
  const byId = new Map(notes.map((n) => [n.id, n]))
  // Two people moving notes at once could make a loop, and a loop would vanish from the list.
  const loops = (n: Note) => {
    const seen = new Set<string>()
    for (let at = byId.get(n.parent ?? ''); at && !seen.has(at.id); at = byId.get(at.parent ?? '')) {
      if (at.id === n.id) return true
      seen.add(at.id)
    }
    return false
  }
  const roots: Note[] = []
  const kids = new Map<string, Note[]>()
  for (const n of notes) {
    if (!n.parent || !byId.has(n.parent) || loops(n)) roots.push(n)
    else kids.set(n.parent, [...(kids.get(n.parent) ?? []), n])
  }
  kids.forEach((list) => list.sort(order))
  return { roots, children: (id) => kids.get(id) ?? [] }
}

/** The note and everything below it. */
export function branch(tree: NoteTree, id: string): Set<string> {
  const out = new Set([id])
  for (const x of out) tree.children(x).forEach((n) => out.add(n.id))
  return out
}
