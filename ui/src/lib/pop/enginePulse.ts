/**
 * enginePulse.ts
 * Animación de pulsos ópticos unificados (VER COMUNICACIÓN y linternas) en el Armario (POP v25).
 * Usa WeakMap para cachear `getTotalLength()` sin mutar nodos SVG.
 */
import { PULSE_GAP, PULSE_LEN, PULSE_SPEED } from './enginePure'

export interface PulseItem {
  cid: number
  src: string
  dst: string
  parent: number | null
  root: number
  off: number
  len: number
}

const pathLenCache = new WeakMap<SVGGeometryElement, number>()

function lenOfEl(el: SVGGeometryElement): number {
  const cached = pathLenCache.get(el)
  if (cached) return cached
  const len = el.getTotalLength()
  pathLenCache.set(el, len)
  return len
}

export function frameLight(t: number, items: PulseItem[], sel: string): void {
  const els = new Map<number, SVGGeometryElement>()
  document.querySelectorAll<SVGGeometryElement>(sel).forEach((el) => {
    if (!el.closest('.hidden')) {
      els.set(Number(el.dataset.cid), el)
    }
  })
  if (!els.size) return

  const by = new Map(items.map((i) => [i.cid, i]))
  items.forEach((i) => {
    const el = els.get(i.cid)
    i.len = el ? lenOfEl(el) : 0
  })

  const offOf = (i: PulseItem, g = 0): number => {
    const pr = i.parent != null ? by.get(i.parent) : undefined
    return pr && g < 200 ? offOf(pr, g + 1) + pr.len : 0
  }

  let total = 0
  items.forEach((i) => {
    i.off = offOf(i)
    total = Math.max(total, i.off + i.len)
  })

  const v = PULSE_SPEED / 1000
  const dur = total / v
  const tc = t % (dur + PULSE_GAP)

  items.forEach((i) => {
    const el = els.get(i.cid)
    if (!el) return
    const s = v * tc - i.off
    const rev = el.dataset.rev === '1'
    let vis = false
    if (tc < dur && s >= 0 && s <= i.len + PULSE_LEN) {
      vis = true
      el.style.strokeDashoffset = String(rev ? s - i.len : PULSE_LEN - s)
    }
    el.style.visibility = vis ? 'visible' : 'hidden'
  })
}
