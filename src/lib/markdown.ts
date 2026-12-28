import DOMPurify from 'dompurify'
import { marked } from 'marked'

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

/** Turns [[Page]] and [[Page|label]] into links, when the reader can see that page. `find` gives a page's address, without the #. */
export function linkWiki(src: string, find: (to: string) => string | null): string {
  return src.replace(/(?<!!)\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, title: string, label?: string) => {
    const ref = find(title.trim())
    const text = escapeHtml((label ?? title).trim())
    return ref ? `<a href="#${escapeHtml(ref)}">${text}</a>` : text
  })
}

export function toHtml(src: string, find: (to: string) => string | null): string {
  const html = marked.parse(linkWiki(src, find), { async: false, breaks: true, gfm: true })
  return DOMPurify.sanitize(html, { FORBID_TAGS: ['style', 'form', 'input', 'iframe'], FORBID_ATTR: ['style'] })
}
