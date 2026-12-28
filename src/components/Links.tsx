import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type TextareaHTMLAttributes } from 'react'
import { linkedFrom, linkTo, renameLinks, resolve, suggest, targetOf, type Target } from '../lib/links'
import { useOfficial } from '../lib/srd'
import { useStore } from '../lib/store'
import { Icon } from './Icon'
import { TextInput } from './ui'

/** How far down a text box the line at `pos` ends. Measured on a copy, since a text box won't say. */
function lineBottom(el: HTMLTextAreaElement, pos: number): number {
  const copy = document.createElement('div')
  const style = getComputedStyle(el)
  for (const k of ['font', 'lineHeight', 'letterSpacing', 'padding', 'borderWidth', 'boxSizing'] as const) copy.style[k] = style[k]
  Object.assign(copy.style, { position: 'absolute', visibility: 'hidden', borderStyle: 'solid', whiteSpace: 'pre-wrap', overflowWrap: 'break-word', width: `${el.offsetWidth}px` })
  copy.textContent = el.value.slice(0, pos)
  const mark = copy.appendChild(document.createElement('span'))
  mark.textContent = '.'
  document.body.append(copy)
  const bottom = mark.offsetTop + mark.offsetHeight + 4 - el.scrollTop
  copy.remove()
  return Math.max(0, Math.min(bottom, el.offsetHeight))
}

/** A text box that offers pages to link to once [[ is typed. */
export function LinkTextarea({ value, onText, ...rest }: { value: string; onText: (text: string) => void } & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const { me } = useStore()
  const box = useRef<HTMLTextAreaElement>(null)
  /** Where the open link starts and the caret is, while choosing. */
  const [open, setOpen] = useState<{ from: number; to: number } | null>(null)
  const [on, setOn] = useState(0)
  const caret = useRef<number | null>(null)
  const listId = useId()
  const used = useRef(false)
  const picker = useRef<HTMLDivElement>(null)
  const [top, setTop] = useState(0)
  const from = open?.from
  useLayoutEffect(() => { if (from !== undefined && box.current) setTop(lineBottom(box.current, from)) }, [from])
  // The arrow keys can pass the end of what shows.
  useEffect(() => { picker.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' }) }, [on])
  useEffect(() => { if (from !== undefined) picker.current?.scrollIntoView({ block: 'nearest' }) }, [from, top])
  useOfficial(me.role === 'dm' && open !== null)
  const list = open ? suggest(value.slice(open.from, open.to)) : []
  const at = Math.min(on, list.length - 1)
  useLayoutEffect(() => {
    if (caret.current === null || !box.current) return
    box.current.setSelectionRange(caret.current, caret.current)
    caret.current = null
  })
  const look = (text: string, pos: number) => {
    const m = text.slice(0, pos).match(/\[\[([^[\]|\n]*)$/)
    setOpen(m ? { from: pos - m[1].length, to: pos } : null)
    setOn(0)
  }
  const change = (text: string, pos: number) => {
    caret.current = pos
    onText(text)
    look(text, pos)
  }
  const start = () => {
    const el = box.current!
    // Without a caret of its own yet, the link goes at the end.
    const [a, b] = used.current ? [el.selectionStart, el.selectionEnd] : [value.length, value.length]
    el.focus()
    // Marked text becomes the search.
    const word = value.slice(a, b).replace(/[[\]|\n]+/g, ' ')
    change(`${value.slice(0, a)}[[${word}${value.slice(b)}`, a + 2 + word.length)
  }
  const choose = (t: Target) => {
    if (!open) return
    const link = linkTo(t)
    const before = value.slice(0, open.from - 2)
    change(`${before}${link}${value.slice(open.to).replace(/^\]\]/, '')}`, before.length + link.length)
    setOpen(null)
  }
  const keys = (e: KeyboardEvent) => {
    if (!open) return
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(null) }
    if (!list.length) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setOn((at + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length) }
    else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); choose(list[at]) }
  }
  return (
    <div className="linked">
      <textarea
        {...rest} ref={box} value={value} aria-controls={open ? listId : undefined} aria-activedescendant={list.length ? `${listId}-${at}` : undefined}
        onChange={(e) => { onText(e.target.value); look(e.target.value, e.target.selectionStart) }}
        onKeyDown={keys} onClick={(e) => look(value, e.currentTarget.selectionStart)} onFocus={(e) => { used.current = true; rest.onFocus?.(e) }} onBlur={(e) => { setOpen(null); rest.onBlur?.(e) }}
      />
      {open && (
        <div ref={picker} className="link-pick" style={{ top }} onMouseDown={(e) => e.preventDefault()}>
          <ul id={listId} role="listbox" aria-label="Link to">
            {list.map((t, i) => (
              <li key={t.ref} id={`${listId}-${i}`} role="option" aria-selected={i === at} onClick={() => choose(t)}>
                <Icon name={t.icon} size={18} /> <span>{t.title}<small>{t.type}{t.hidden && t.type !== 'Official monster' ? ', DM only' : ''}</small></span>
              </li>
            ))}
          </ul>
          <p className="hint" role="status">{!list.length ? 'Nothing has that name.' : me.role === 'dm' && list.some((t) => t.hidden) ? "In text players can read, they see a DM only page's name but can't open it." : ''}</p>
        </div>
      )}
      {Number(rest.rows) > 2 && <button type="button" className="btn small" onMouseDown={(e) => e.preventDefault()} onClick={start}><Icon name="link" size={16} /> Add link</button>}
    </div>
  )
}

/** A name box that keeps links working: they follow the page to its new name. */
export function TitleInput({ page, value, onSave, id }: { page: string; value: string; onSave: (v: string) => void; id?: string }) {
  const before = useRef<string | null>(null)
  const finish = () => {
    const old = before.current
    before.current = null
    const now = targetOf(page)?.title
    if (old !== null && now !== undefined && now !== old) renameLinks(old, page)
  }
  // Leaving the page saves the last typing first, just after this.
  useEffect(() => () => queueMicrotask(finish), [])
  return (
    <div className="linked" onFocus={() => { before.current = resolve(value)?.ref === page ? value : null }} onBlur={finish}>
      <TextInput id={id} value={value} onSave={onSave} />
    </div>
  )
}

/** What points to this page. */
export function LinkedFrom({ page }: { page: string }) {
  useStore()
  const list = linkedFrom(page)
  if (!list.length) return null
  return (
    <section className="linked-from" aria-label="Linked from">
      <h2>Linked from</h2>
      <div className="row">
        {list.map((t) => <a key={t.ref} className="btn small" href={`#${t.ref}`} title={t.type}><Icon name={t.icon} size={16} /> {t.title}{t.hidden && <Icon name="hidden" size={14} />}</a>)}
      </div>
    </section>
  )
}
