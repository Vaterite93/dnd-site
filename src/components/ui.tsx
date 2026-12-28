import { useCallback, useEffect, useId, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import { useImage } from '../lib/images'
import { toHtml } from '../lib/markdown'
import { resolve } from '../lib/links'
import { useOfficial } from '../lib/srd'
import { useStore } from '../lib/store'
import type { Crop, Visibility } from '../lib/types'
import { Icon, type IconName } from './Icon'
import { LinkTextarea } from './Links'

export function IconButton({ icon, label, onClick, active, className = '' }: { icon: IconName; label: string; onClick: () => void; active?: boolean; className?: string }) {
  return (
    <button type="button" className={`icon-btn ${active ? 'on' : ''} ${className}`} title={label} aria-label={label} aria-pressed={active} onClick={onClick}>
      <Icon name={icon} />
    </button>
  )
}

/** Deleting takes two presses, because it can't be undone. */
export function DeleteButton({ what, onDelete }: { what: string; onDelete: () => void }) {
  const [asked, setAsked] = useState(false)
  if (!asked)
    return (
      <button type="button" className="btn quiet" onClick={() => setAsked(true)}>
        <Icon name="trash" size={18} /> Delete {what}
      </button>
    )
  return (
    <span className="row">
      <button type="button" className="btn danger" onClick={onDelete} autoFocus>
        Delete for good
      </button>
      <button type="button" className="btn quiet" onClick={() => setAsked(false)}>
        Keep it
      </button>
    </span>
  )
}

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
    return () => d?.close()
  }, [])
  return (
    <dialog ref={ref} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose() }}>
      <header className="dialog-head">
        <h2>{title}</h2>
        <IconButton icon="close" label="Close" onClick={onClose} />
      </header>
      {children}
    </dialog>
  )
}

export function Field({ label, children, wide }: { label: string; children: (id: string) => ReactNode; wide?: boolean }) {
  const id = useId()
  return (
    <div className={wide ? 'field wide' : 'field'}>
      <label htmlFor={id}>{label}</label>
      {children(id)}
    </div>
  )
}

/** Text input that saves shortly after typing stops, when you leave it, and when the page closes. */
export function TextInput({ value, onSave, id, multiline, plain, label, placeholder, rows = 4 }: { value: string; onSave: (v: string) => void; id?: string; multiline?: boolean; /** Text where [[links]] don't work. */ plain?: boolean; label?: string; placeholder?: string; rows?: number }) {
  const [draft, setDraft] = useState(value)
  const focused = useRef(false)
  /** Text not saved yet, or null. */
  const pending = useRef<string | null>(null)
  const timer = useRef(0)
  const save = useRef(onSave)
  save.current = onSave
  const flush = useCallback(() => {
    clearTimeout(timer.current)
    const text = pending.current
    pending.current = null
    if (text !== null) save.current(text)
  }, [])
  useEffect(() => {
    if (!focused.current) setDraft(value)
  }, [value])
  useEffect(() => {
    addEventListener('pagehide', flush)
    return () => {
      removeEventListener('pagehide', flush)
      flush()
    }
  }, [flush])
  const type = (text: string) => {
    setDraft(text)
    pending.current = text
    clearTimeout(timer.current)
    timer.current = window.setTimeout(flush, 700)
  }
  const props = {
    id, placeholder, 'aria-label': label, value: draft,
    onFocus: () => { focused.current = true },
    onBlur: () => {
      focused.current = false
      if (pending.current !== null) flush()
      else setDraft(value)
    },
  }
  if (multiline && !plain) return <LinkTextarea rows={rows} {...props} onText={type} />
  const onChange = (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => type(e.target.value)
  return multiline ? <textarea rows={rows} {...props} onChange={onChange} /> : <input type="text" {...props} onChange={onChange} />
}

export function NumberInput({ value, onSave, id, label, min = -999, max = 99999 }: { value: number; onSave: (v: number) => void; id?: string; label?: string; min?: number; max?: number }) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <input
      type="number" id={id} aria-label={label} min={min} max={max} step="any" value={draft ?? value}
      onChange={(e) => {
        setDraft(e.target.value)
        const n = Number(e.target.value)
        if (e.target.value !== '' && Number.isFinite(n) && n >= min && n <= max) onSave(n)
      }}
      onBlur={() => setDraft(null)}
    />
  )
}

export function VisibilityToggle({ value, onChange }: { value: Visibility; onChange: (v: Visibility) => void }) {
  return (
    <div className="segmented" role="group" aria-label="Who can see this">
      <button type="button" aria-pressed={value === 'party'} onClick={() => onChange('party')}>
        <Icon name="eye" size={18} /> Everyone
      </button>
      <button type="button" aria-pressed={value === 'dm'} onClick={() => onChange('dm')}>
        <Icon name="hidden" size={18} /> DM only
      </button>
    </div>
  )
}

export const DmTag = () => (
  <span className="dm-tag">
    <Icon name="hidden" size={14} /> DM only
  </span>
)

export function Markdown({ text }: { text: string }) {
  const { me, version } = useStore()
  const dm = me.role === 'dm'
  // A name nothing else has may be an official monster, which only the DM can open.
  const official = useOfficial(dm && [...text.matchAll(/\[\[([^\]|]+)/g)].some((m) => !resolve(m[1]))).list
  const html = useMemo(() => toHtml(text, (to) => resolve(to)?.ref ?? null), [text, version, official])
  return <div className="prose" dangerouslySetInnerHTML={{ __html: html }} />
}

/** Fills its frame with the chosen part of a picture. */
export function Cropped({ url, crop }: { url: string; crop?: Crop }) {
  const at = `${(crop?.x ?? 0.5) * 100}% ${(crop?.y ?? 0.5) * 100}%`
  // Scaling from the same point that the picture is aligned to works at any frame size.
  return <span className="cropped" style={{ backgroundImage: `url("${url}")`, backgroundPosition: at, transformOrigin: at, transform: `scale(${crop?.zoom ?? 1})` }} />
}

export function Avatar({ name, color, image, crop, size = 48 }: { name: string; color: string; image: string; crop?: Crop; size?: number }) {
  const url = useImage(image)
  const initials = name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase()
  return (
    <span className="avatar" style={{ background: color, width: size, height: size, fontSize: size * 0.4 }} aria-hidden="true">
      {url ? <Cropped url={url} crop={crop} /> : initials}
    </span>
  )
}

export function FileButton({ label, accept, onFile, onFiles, className = 'btn' }: { label: string; accept: string; onFile?: (f: File) => void; /** Lets several files be picked at once. */ onFiles?: (f: File[]) => void; className?: string }) {
  return (
    <label className={`${className} file`}>
      <Icon name="upload" size={18} /> {label}
      <input type="file" accept={accept} multiple={Boolean(onFiles)} onChange={(e) => { const all = [...(e.target.files ?? [])]; e.target.value = ''; if (all.length) { onFile?.(all[0]); onFiles?.(all) } }} />
    </label>
  )
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <h2>{title}</h2>
      {children}
    </div>
  )
}

export const formatDate = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return y ? new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }) : ''
}
export const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
