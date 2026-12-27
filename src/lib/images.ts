import { useEffect, useState } from 'react'
import coast from '../assets/lantern-coast.svg'
import crypt from '../assets/drowned-crypt.svg'
import { newId } from './rules'
import { backend } from './store'

const BUILT_IN: Record<string, string> = { 'builtin:coast': coast, 'builtin:crypt': crypt }
const MAX_SIDE = 5000
const MAX_MB = 35
const urls = new Map<string, Promise<string>>()

function load(id: string): Promise<string> {
  if (BUILT_IN[id]) return Promise.resolve(BUILT_IN[id])
  let p = urls.get(id)
  if (!p) {
    p = backend.getImage(id).then((b) => (b ? URL.createObjectURL(b) : ''))
    urls.set(id, p)
    // A failed or missing image may arrive later, so don't remember it.
    p.then((u) => u || urls.delete(id), () => urls.delete(id))
  }
  return p
}

/** URL of a stored image, or '' while it loads. */
export function useImage(id: string): string {
  const [loaded, setLoaded] = useState({ id: '', url: '' })
  useEffect(() => {
    let live = true
    if (id) load(id).then((url) => live && setLoaded({ id, url }), () => {})
    return () => {
      live = false
    }
  }, [id])
  return loaded.id === id ? loaded.url : BUILT_IN[id] ?? ''
}

export interface Upload {
  image: string
  width: number
  height: number
}

/** Why a picked file is too big to upload, or '' if it's fine. Every picture upload goes through this. */
export const tooBig = (bytes: number) =>
  bytes > MAX_MB * 1024 * 1024 ? `That picture is ${(Math.ceil((bytes / 1024 / 1024) * 10) / 10).toLocaleString()} MB. The limit is ${MAX_MB} MB, so try a smaller copy.` : ''

/** Shrinks very large pictures and stores them as WebP, so huge maps stay usable. */
export async function saveImage(file: Blob, maxSide = MAX_SIDE): Promise<Upload> {
  const problem = tooBig(file.size)
  if (problem) throw new Error(problem)
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new Error("That file couldn't be read as a picture. Try a JPG, PNG or WebP.")
  }
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const width = Math.round(bitmap.width * scale)
  const height = Math.round(bitmap.height * scale)
  let blob = file
  if (scale < 1 || file.size > 1_500_000) {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('This picture is too large for your browser to shrink. Try a smaller copy.')
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(bitmap, 0, 0, width, height)
    // The free database plan holds 1 GB in all, so aim for a few megabytes a map.
    let small: Blob | null = null
    for (const quality of [0.85, 0.7, 0.5]) {
      small = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/webp', quality))
      if (small && small.size < 4_000_000) break
    }
    if (!small) throw new Error('This picture is too large for your browser to shrink. Try a smaller copy.')
    blob = small
  }
  bitmap.close()
  const image = `img-${newId()}`
  await backend.putImage(image, blob)
  return { image, width, height }
}

/** Finds a grid size such as "30x20" in a map's file name. */
export function gridFromName(name: string, width: number, height: number): number | null {
  for (const m of name.matchAll(/(?<!\d)(\d{1,3})\s*[x×]\s*(\d{1,3})(?!\d)/gi)) {
    const [a, b] = [Number(m[1]), Number(m[2])]
    if (a < 5 || b < 5) continue
    const ratio = width / height
    if (Math.abs(a / b - ratio) / ratio < 0.06) return a
    if (Math.abs(b / a - ratio) / ratio < 0.06) return b
  }
  return null
}
