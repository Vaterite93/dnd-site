import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { saveImage, useImage } from '../lib/images'
import { CENTERED, panCrop, zoomCrop } from '../lib/crop'
import type { Crop } from '../lib/types'
import { Cropped, Dialog, FileButton } from './ui'
import { Icon } from './Icon'

const SIZE = 260

/** Buttons to upload a portrait and to choose which part of it shows. */
export function PortraitButtons({ what = 'portrait', image, crop, onSave }: { what?: 'portrait' | 'picture'; image: string; crop?: Crop; onSave: (patch: { portrait?: string; crop: Crop }) => void }) {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const upload = async (file: File) => {
    try {
      onSave({ portrait: (await saveImage(file, 1200)).image, crop: CENTERED })
      setError('')
      setOpen(true)
    } catch (e) {
      setError((e as Error).message)
    }
  }
  return (
    <>
      <FileButton label={image ? `New ${what}` : what[0].toUpperCase() + what.slice(1)} accept="image/*" onFile={upload} />
      {image && <button type="button" className="btn" onClick={() => setOpen(true)}><Icon name="fit" size={18} /> Adjust {what}</button>}
      {error && <p className="error" role="alert">{error}</p>}
      {open && image && <Adjust key={image} what={what} image={image} start={crop ?? CENTERED} onClose={() => setOpen(false)} onSave={(c) => { onSave({ crop: c }); setOpen(false) }} />}
    </>
  )
}

function Adjust({ what, image, start, onSave, onClose }: { what: string; image: string; start: Crop; onSave: (c: Crop) => void; onClose: () => void }) {
  const url = useImage(image)
  const [crop, setCrop] = useState(start)
  /** Width divided by height, needed to turn a drag into a position. */
  const [ratio, setRatio] = useState(1)
  const frame = useRef<HTMLDivElement>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  useEffect(() => {
    if (!url) return
    const img = new Image()
    img.onload = () => setRatio(img.naturalWidth / img.naturalHeight || 1)
    img.src = url
  }, [url])
  useEffect(() => {
    const el = frame.current!
    // React registers wheel listeners as passive, which can't stop the dialog from scrolling.
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      setCrop((c) => zoomCrop(c, c.zoom * Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0015))))
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [])
  const down = (e: PointerEvent) => {
    frame.current!.setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
  }
  const move = (e: PointerEvent) => {
    const last = pointers.current.get(e.pointerId)
    if (!last) return
    const now = { x: e.clientX, y: e.clientY }
    const other = [...pointers.current].find(([id]) => id !== e.pointerId)?.[1]
    pointers.current.set(e.pointerId, now)
    if (other) {
      const was = Math.hypot(last.x - other.x, last.y - other.y)
      const is = Math.hypot(now.x - other.x, now.y - other.y)
      if (was > 0) setCrop((c) => zoomCrop(c, (c.zoom * is) / was))
    } else setCrop((c) => panCrop(c, now.x - last.x, now.y - last.y, SIZE, ratio))
  }
  const up = (e: PointerEvent) => pointers.current.delete(e.pointerId)
  const key = (e: KeyboardEvent) => {
    const step = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }[e.key]
    if (!step) return
    e.preventDefault()
    setCrop((c) => panCrop(c, step[0], step[1], SIZE, ratio))
  }
  return (
    <Dialog title={`Adjust ${what}`} onClose={onClose}>
      <div className="adjust">
        <div
          ref={frame} className="adjust-frame" style={{ width: SIZE, height: SIZE }} tabIndex={0} role="group" aria-label="Preview. Drag it or use the arrow keys to move it."
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key}
        >
          {url && <Cropped url={url} crop={crop} />}
        </div>
        <p className="hint">Drag the picture to move it. Zoom in to move it further.</p>
        <label className="adjust-zoom">Size <input type="range" min={1} max={5} step={0.01} value={crop.zoom} onChange={(e) => { const z = Number(e.target.value); setCrop((c) => zoomCrop(c, z)) }} /></label>
        <div className="row">
          <button type="button" className="btn primary" onClick={() => onSave(crop)}>Save</button>
          <button type="button" className="btn" onClick={() => setCrop(CENTERED)}>Start over</button>
        </div>
      </div>
    </Dialog>
  )
}
