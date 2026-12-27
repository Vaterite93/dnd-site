import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, type PointerEvent, type ReactNode } from 'react'
import { IconButton } from './ui'

export interface Point {
  x: number
  y: number
}
export interface PanZoomHandle {
  toMap(clientX: number, clientY: number): Point
  focus(x: number, y: number): void
}
interface Props {
  width: number
  height: number
  label: string
  children: ReactNode
  /** A press on the map itself, in image pixels. */
  onTap?: (p: Point) => void
  /** When set, dragging draws instead of moving the map. */
  onDraw?: (phase: 'start' | 'move' | 'end', p: Point) => void
}

/** A picture you can drag, scroll or pinch to zoom. Children use image pixels. */
export const PanZoom = forwardRef<PanZoomHandle, Props>(function PanZoom({ width, height, label, children, onTap, onDraw }, ref) {
  const box = useRef<HTMLDivElement>(null)
  const world = useRef<HTMLDivElement>(null)
  const view = useRef({ x: 0, y: 0, s: 1, touched: false })
  const pointers = useRef(new Map<number, Point>())
  const gesture = useRef({ moved: 0, drawing: false })

  const paint = useCallback(() => {
    const { x, y, s } = view.current
    if (!world.current) return
    world.current.style.transform = `translate(${x}px, ${y}px) scale(${s})`
    world.current.style.setProperty('--inv', String(1 / s))
    // Names would pile up when the whole map is this small.
    world.current.classList.toggle('far', width * s < 600)
  }, [width])

  const fitScale = useCallback(() => {
    const b = box.current
    return b ? Math.min(b.clientWidth / width, b.clientHeight / height) : 1
  }, [width, height])

  const fit = useCallback(() => {
    const b = box.current
    if (!b) return
    const s = fitScale()
    view.current = { s, x: (b.clientWidth - width * s) / 2, y: (b.clientHeight - height * s) / 2, touched: false }
    paint()
  }, [fitScale, width, height, paint])

  const zoomAt = useCallback(
    (cx: number, cy: number, factor: number) => {
      const v = view.current
      const min = fitScale() * 0.6
      const s = Math.max(min, Math.min(Math.max(6, min * 4), v.s * factor))
      view.current = { s, x: cx - ((cx - v.x) * s) / v.s, y: cy - ((cy - v.y) * s) / v.s, touched: true }
      paint()
    },
    [fitScale, paint],
  )
  const zoomCenter = (f: number) => box.current && zoomAt(box.current.clientWidth / 2, box.current.clientHeight / 2, f)

  const toMap = useCallback((clientX: number, clientY: number): Point => {
    const r = box.current!.getBoundingClientRect()
    const { x, y, s } = view.current
    return { x: (clientX - r.left - x) / s, y: (clientY - r.top - y) / s }
  }, [])

  useImperativeHandle(ref, () => ({
    toMap,
    focus(x, y) {
      const b = box.current
      if (!b) return
      const s = Math.max(view.current.s, fitScale() * 1.6)
      view.current = { s, x: b.clientWidth / 2 - x * s, y: b.clientHeight / 2 - y * s, touched: true }
      paint()
    },
  }))

  useLayoutEffect(fit, [fit])
  useEffect(() => {
    const b = box.current!
    let size = [b.clientWidth, b.clientHeight]
    const ro = new ResizeObserver(() => {
      const [w, h] = size
      size = [b.clientWidth, b.clientHeight]
      if (!view.current.touched) return fit()
      // Keep what was in the middle in the middle.
      view.current.x += (size[0] - w) / 2
      view.current.y += (size[1] - h) / 2
      paint()
    })
    ro.observe(b)
    // React registers wheel listeners as passive, which can't stop the page from scrolling.
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = b.getBoundingClientRect()
      zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0015)))
    }
    b.addEventListener('wheel', wheel, { passive: false })
    return () => {
      ro.disconnect()
      b.removeEventListener('wheel', wheel)
    }
  }, [fit, zoomAt, paint])

  const down = (e: PointerEvent) => {
    if (e.button > 1) return
    box.current!.setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.current.size === 1) {
      gesture.current = { moved: 0, drawing: Boolean(onDraw) && e.button === 0 }
      if (gesture.current.drawing) onDraw!('start', toMap(e.clientX, e.clientY))
    } else {
      gesture.current.moved = 99
      if (gesture.current.drawing) onDraw?.('end', toMap(e.clientX, e.clientY))
      gesture.current.drawing = false
    }
  }
  const move = (e: PointerEvent) => {
    const last = pointers.current.get(e.pointerId)
    if (!last) return
    const now = { x: e.clientX, y: e.clientY }
    if (gesture.current.drawing) {
      onDraw?.('move', toMap(e.clientX, e.clientY))
    } else if (pointers.current.size === 2) {
      const other = [...pointers.current].find(([id]) => id !== e.pointerId)![1]
      const r = box.current!.getBoundingClientRect()
      const before = Math.hypot(last.x - other.x, last.y - other.y)
      const after = Math.hypot(now.x - other.x, now.y - other.y)
      view.current.x += (now.x - last.x) / 2
      view.current.y += (now.y - last.y) / 2
      if (before > 0) zoomAt((now.x + other.x) / 2 - r.left, (now.y + other.y) / 2 - r.top, after / before)
    } else {
      gesture.current.moved += Math.hypot(now.x - last.x, now.y - last.y)
      if (gesture.current.moved > 4) {
        view.current.x += now.x - last.x
        view.current.y += now.y - last.y
        view.current.touched = true
        paint()
      }
    }
    pointers.current.set(e.pointerId, now)
  }
  const up = (e: PointerEvent) => {
    if (!pointers.current.delete(e.pointerId) || pointers.current.size) return
    const p = toMap(e.clientX, e.clientY)
    if (gesture.current.drawing) onDraw?.('end', p)
    else if (gesture.current.moved <= 4 && e.type === 'pointerup') onTap?.(p)
    gesture.current.drawing = false
  }

  return (
    <div
      ref={box} className={`panzoom ${onDraw ? 'drawing' : ''}`} tabIndex={0} role="group" aria-label={label}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return
        const step = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[e.key]
        if (step) {
          e.preventDefault()
          view.current.x += step[0]
          view.current.y += step[1]
          view.current.touched = true
          paint()
        } else if (e.key === '+' || e.key === '=') zoomCenter(1.3)
        else if (e.key === '-') zoomCenter(1 / 1.3)
        else if (e.key === '0') fit()
      }}
    >
      <div ref={world} className="world" style={{ width, height }}>
        {children}
      </div>
      <div className="zoom" onPointerDown={(e) => e.stopPropagation()}>
        <IconButton icon="plus" label="Zoom in" onClick={() => zoomCenter(1.4)} />
        <IconButton icon="minus" label="Zoom out" onClick={() => zoomCenter(1 / 1.4)} />
        <IconButton icon="fit" label="Show the whole map" onClick={fit} />
      </div>
    </div>
  )
})
