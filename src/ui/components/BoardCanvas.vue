<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { cardAt, cellAt, distance, figAt, fit as fitCam, keep, markAt, seen, snap, snapMark, strokeHit, thin, zoomAt, type Board, type Cam, type Card, type Cell, type Fig, type Fog, type Mark, type Paint, type Shape, type Stroke } from '../lib/board'
import { cardRatio, draw, FogMask, Pics, type Measure, type Ping, type Scene } from '../lib/board-draw'

export type Tool = { kind: 'hand' | 'measure' | 'erase' } | { kind: 'draw'; shape: Shape; color: string; width: number; fill: boolean } | { kind: 'fog'; paint: Omit<Paint, 'points'> } | { kind: 'place'; template: Mark } | { kind: 'add' } | { kind: 'card' }
const p = defineProps<{ board: Board; figs: Fig[]; marks: Mark[]; strokes: Stroke[]; fog: Fog | null; pending: Paint[]; tool: Tool; sel: number[]; mark: number; cards: Card[]; cardW: number; card: number; active: boolean }>()
const emit = defineEmits<{
  select: [ids: number[]]; mark: [id: number]; open: [id: number]; move: [list: { id: number; x: number; y: number }[], slow: boolean]; moving: [id: number, x: number, y: number]; moveMark: [id: number, x: number, y: number]; movingMark: [id: number, x: number, y: number]
  card: [id: number]; moveCard: [id: number, x: number, y: number]
  stroke: [s: Omit<Stroke, 'id'>]; erase: [id: number]; paint: [p: Paint]; place: [x: number, y: number]; measure: [ini: Cell, fin: Cell]; unmeasure: []; ping: [x: number, y: number]; cancel: []; remove: []
}>()
const box = ref<HTMLElement>(), cv = ref<HTMLCanvasElement>(), cursor = ref('grab'), zoom = ref(1)
const mask = new FogMask(), pics = new Pics(() => dirty()), moved = new Map<string, { x: number; y: number }>()
// Fuera de la reactividad de Vue: cambian en cada fotograma.
let cam: Cam = { x: 0, y: 0, z: 1 }, w = 0, h = 0, dpr = 1, frame = 0, placed = false, whole = true
let hover: Scene['hover'] = null, draft: Stroke | null = null, rect: Scene['rect'] = null, measuring: Scene['measure'] = null, brush: Scene['brush'] = null, ghost: Scene['ghost'] = null
const measures: Measure[] = [], pings: Ping[] = []
type Drag = { kind: 'pan' | 'figs' | 'mark' | 'rect' | 'draw' | 'fog' | 'measure' | 'click' | 'card'; id?: number; sx: number; sy: number; wx: number; wy: number; on: boolean; from?: Map<number, { x: number; y: number }>; points?: [number, number][] }
let drag: Drag | null = null

const dirty = () => { frame ||= requestAnimationFrame(paint) }
function paint(now: number) {
  frame = 0
  const x = cv.value?.getContext('2d')
  if (!x || !p.active || !w) return
  for (const l of [measures, pings] as any[][]) for (let i = l.length; i--;) if ((l[i].until ?? l[i].from + 1400) < now) l.splice(i, 1)
  draw(x, { board: p.board, figs: visible(), marks: p.marks, strokes: p.strokes, fog: mask, cam, w, h, dpr, sel: new Set(p.sel), mark: p.mark, cards: p.cards, cardW: p.cardW, card: p.card, hover, moved, draft, rect, measure: measuring, measures, pings, brush, ghost }, pics, now)
  if (pings.length || measures.some((m) => m.until - now < 1000)) dirty()
  else if (measures.length) { clearTimeout(wake); wake = setTimeout(dirty, Math.min(...measures.map((m) => m.until)) - now - 1000) }
}
let wake: any
let drawn: Fig[] = []
const visible = () => drawn
watch([() => p.figs, () => p.sel], () => {
  // Lo elegido va encima, para no perderlo entre otras figuras.
  drawn = p.figs.filter((f) => seen(f, p.board.es_director)).sort((a, b) => Number(p.sel.includes(a.id)) - Number(p.sel.includes(b.id)))
  if (hover && 'personaje_id' in hover) hover = drawn.find((f) => f.id === hover!.id) ?? null
  if (!drag) moved.clear()
  dirty()
}, { immediate: true })
watch(() => p.marks, () => { if (!drag) moved.clear(); dirty() })
watch(() => p.strokes, () => { if (!drag) moved.clear(); dirty() })
watch(() => p.mark, dirty)
watch(() => p.cards, () => { if (!drag) moved.clear(); dirty() })
watch([() => p.cardW, () => p.card], dirty)
watch([() => p.fog, () => p.pending, () => [p.board.ancho_px, p.board.alto_px]], () => { mask.set(p.board, p.fog, p.pending); dirty() }, { immediate: true })
watch(() => p.board, (b, old) => { if (b.id !== old.id || b.ancho_px !== old.ancho_px) fit(); dirty() })
watch(() => p.active, (a) => { if (a) { size(); dirty() } })
watch(() => p.tool, () => { draft = rect = measuring = brush = ghost = null; look(); dirty() })

function size() {
  const r = box.value!.getBoundingClientRect()
  if (!r.width || !r.height) return
  const cx = placed ? (w / 2 - cam.x) / cam.z : 0, cy = placed ? (h / 2 - cam.y) / cam.z : 0
  w = r.width; h = r.height; dpr = devicePixelRatio || 1
  cv.value!.width = Math.round(w * dpr); cv.value!.height = Math.round(h * dpr)
  // Mientras se vea entero, sigue viéndose entero al abrir el panel o cambiar la ventana.
  if (placed && !whole) set({ z: cam.z, x: w / 2 - cx * cam.z, y: h / 2 - cy * cam.z }); else fit()
  if (frame) { cancelAnimationFrame(frame); frame = 0 }
  paint(performance.now()) // cambiar de tamaño borra el lienzo: se repinta ya para que no parpadee
}
function set(c: Cam) { whole = false; cam = keep(c, p.board, w, h); zoom.value = cam.z; dirty() }
/** Ancho que tapan las herramientas. */
const BAR = 44
function fit() { if (w) { placed = true; const c = fitCam(p.board, w - BAR, h); set({ ...c, x: c.x + BAR }); whole = true } }
const by = (k: number, x = w / 2, y = h / 2) => set(zoomAt(cam, k, x, y))
function center(x: number, y: number) { set({ z: cam.z, x: w / 2 - x * cam.z, y: h / 2 - y * cam.z }) }
/** Lleva la vista a un punto solo si no se ve. */
function show(x: number, y: number) { const a = x * cam.z + cam.x, b = y * cam.z + cam.y; if (a < 40 || b < 40 || a > w - 40 || b > h - 40) center(x, y) }
const ping = (x: number, y: number) => { pings.push({ x, y, from: performance.now() }); dirty() }
function measure(who: number, ini: Cell | null, fin?: Cell) {
  const i = measures.findIndex((m) => m.who === who)
  if (i >= 0) measures.splice(i, 1)
  if (ini && fin) measures.push({ who, ini, fin, until: performance.now() + 11_000 })
  dirty()
}
defineExpose({ fit, by, center, show, ping, measure, zoom, view: () => ({ zoom: cam.z, scrollLeft: Math.max(0, -cam.x), scrollTop: Math.max(0, -cam.y) }), look: (z: number, l: number, t: number) => set({ z: Math.min(4, Math.max(0.1, z)), x: -l, y: -t }) })

// ---------- puntero ----------
let space = false, sent = 0
const touches = new Map<number, { x: number; y: number }>()
let pinch = 0
const at = (e: PointerEvent | MouseEvent) => { const r = cv.value!.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top; return { sx, sy, x: (sx - cam.x) / cam.z, y: (sy - cam.y) / cam.z } }
const inBoard = (x: number, y: number) => ({ x: Math.min(p.board.ancho_px, Math.max(0, x)), y: Math.min(p.board.alto_px, Math.max(0, y)) })
const veiled = (x: number, y: number) => !p.board.es_director && mask.covers(x, y)
const target = (x: number, y: number) => {
  if (veiled(x, y)) return {}
  const f = figAt(p.board, visible(), x, y)
  if (f) return { f }
  const c = cardAt(p.cards, p.cardW, (k) => cardRatio(k, pics), x, y)
  return c ? { c } : { m: markAt(p.board, p.marks.filter((m) => m.visible || m.permiso), x, y) }
}
const mine = (s: Stroke) => p.board.es_director || s.usuario_id === p.board.usuario_id
const look = (t: { f?: Fig; m?: Mark; c?: Card } = {}) => { cursor.value = drag?.kind === 'pan' && drag.on ? 'grabbing' : space ? 'grab' : p.tool.kind !== 'hand' ? 'crosshair' : t.f || t.m || t.c ? 'pointer' : 'grab' }

function down(e: PointerEvent) {
  cv.value!.setPointerCapture(e.pointerId);
  const { sx, sy, x, y } = at(e), t = p.tool
  if (e.pointerType === 'touch') { touches.set(e.pointerId, { x: sx, y: sy }); if (touches.size === 2) { drop(); drag = null; pinch = spread(); return } }
  const d: Drag = { kind: 'pan', sx, sy, wx: x, wy: y, on: false }
  drag = d; hover = null
  if (e.button || space) return look()
  if (t.kind === 'measure') { d.kind = 'measure'; const c = cellAt(p.board, x, y); measuring = { ini: c, fin: c } }
  else if (t.kind === 'draw') { d.kind = 'draw'; d.on = true; draft = { id: 0, tipo: t.shape, color: t.color, grosor: t.width, relleno: t.fill, geometria: [Math.round(x), Math.round(y)] } }
  else if (t.kind === 'fog') { d.kind = 'fog'; d.on = true; const q = inBoard(x, y); d.points = [[Math.round(q.x), Math.round(q.y)]]; mask.stamp(p.board, { ...t.paint, points: d.points }) }
  else if (t.kind !== 'hand') d.kind = 'click'
  else {
    const { f, m, c } = target(x, y)
    if (f) {
      d.id = f.id
      if (f.permiso) { d.kind = 'figs'; const ids = p.sel.includes(f.id) ? p.sel : [f.id]; d.from = new Map(visible().filter((q) => ids.includes(q.id) && q.permiso).map((q) => [q.id, { x: q.posX, y: q.posY }])) } else d.kind = 'click'
    } else if (m) { d.id = m.id; d.kind = m.permiso && !m.fijo ? 'mark' : 'click'; d.from = new Map([[m.id, { x: m.posX, y: m.posY }]]) }
    else if (c) { d.id = c.id; d.kind = 'card'; d.from = new Map([[c.id, { x: c.posX, y: c.posY }]]) }
    else if (e.shiftKey) d.kind = 'rect'
  }
  look(); dirty()
}
function move(e: PointerEvent) {
  const { sx, sy, x, y } = at(e), d = drag, t = p.tool
  if (e.pointerType === 'touch' && touches.has(e.pointerId)) {
    const old = mid(); touches.set(e.pointerId, { x: sx, y: sy })
    if (touches.size === 2) { const n = spread(), c = mid(); cam = { ...cam, x: cam.x + c.x - old.x, y: cam.y + c.y - old.y }; by(n / pinch, c.x, c.y); pinch = n; return }
  }
  if (!d) {
    const old = hover
    if (t.kind === 'hand') { const q = target(x, y); hover = q.f ?? q.c ?? q.m ?? null; look(q) } else hover = null
    if (t.kind === 'fog') { brush = { p: { ...t.paint, points: [] }, ...inBoard(x, y) }; dirty() }
    if (t.kind === 'place') { const q = t.template.ajustarGrid ? snapMark(p.board, t.template, x, y) : { x, y }; ghost = { t: t.template, ...q }; dirty() }
    if (old !== hover) dirty()
    return
  }
  if (!d.on) { if (Math.hypot(sx - d.sx, sy - d.sy) < 5) return; d.on = true; look() }
  const dx = x - d.wx, dy = y - d.wy
  if (d.kind === 'pan') { set({ z: cam.z, x: cam.x + sx - d.sx, y: cam.y + sy - d.sy }); d.sx = sx; d.sy = sy; return }
  if (d.kind === 'figs') for (const [id, q] of d.from!) moved.set(`f${id}`, { x: q.x + dx, y: q.y + dy })
  else if (d.kind === 'mark') { const q = d.from!.get(d.id!)!; moved.set(`m${d.id}`, { x: q.x + dx, y: q.y + dy }) }
  else if (d.kind === 'card') { const q = d.from!.get(d.id!)!; moved.set(`c${d.id}`, { x: q.x + dx, y: q.y + dy }) }
  else if (d.kind === 'rect') rect = [Math.min(d.wx, x), Math.min(d.wy, y), Math.abs(dx), Math.abs(dy)]
  else if (d.kind === 'measure') measuring = { ini: measuring!.ini, fin: cellAt(p.board, x, y) }
  else if (d.kind === 'draw' && draft) {
    const g = draft.geometria, a = Math.round(x), b = Math.round(y)
    if (draft.tipo !== 'libre') g.splice(2, 2, a, b)
    // Sin esto, un trazo rápido perdería los puntos que el navegador junta en un solo aviso.
    else for (const c of e.getCoalescedEvents?.() ?? [e]) { const q = at(c), l = g.length, u = Math.round(q.x), v = Math.round(q.y); if (g[l - 2] !== u || g[l - 1] !== v) g.push(u, v) }
  } else if (d.kind === 'fog' && t.kind === 'fog') {
    const q = inBoard(x, y), n: [number, number] = [Math.round(q.x), Math.round(q.y)], last = d.points!.at(-1)!
    if (n[0] !== last[0] || n[1] !== last[1]) { mask.stamp(p.board, { ...t.paint, points: [last, n] }); d.points!.push(n) }
    brush = { p: { ...t.paint, points: [] }, ...q }
  }
  // Los demás ven el movimiento a saltos cortos; al servidor solo llega el final.
  if ((d.kind === 'figs' || d.kind === 'mark') && performance.now() - sent > 120) {
    sent = performance.now()
    for (const [k, q] of moved) if (k[0] === 'f') emit('moving', +k.slice(1), Math.round(q.x), Math.round(q.y)); else emit('movingMark', +k.slice(1), Math.round(q.x), Math.round(q.y))
  }
  dirty()
}
function drop() { moved.clear(); draft = rect = measuring = null; if (drag?.kind === 'fog') mask.set(p.board, p.fog, p.pending); dirty() }
function up(e: PointerEvent) {
  touches.delete(e.pointerId)
  if (touches.size < 2) pinch = 0
  const d = drag, t = p.tool, { x, y } = at(e)
  drag = null
  if (!d) return
  if (e.type === 'pointercancel') return drop()
  const add = e.shiftKey || e.ctrlKey || e.metaKey
  if (!d.on) {
    if (e.button) { /* solo desplaza */ }
    else if (d.kind === 'measure') { measuring = null; emit('unmeasure') }
    else if (t.kind === 'place') { const q = t.template.ajustarGrid ? snapMark(p.board, t.template, x, y) : { x, y }; emit('place', Math.round(q.x), Math.round(q.y)) }
    else if (t.kind === 'card') { const q = inBoard(x, y); emit('place', Math.round(q.x), Math.round(q.y)) }
    else if (t.kind === 'add') { const c = cellAt(p.board, x, y); emit('place', Math.max(0, p.board.grid_left + (c.x - 1) * p.board.grid_ancho), Math.max(0, p.board.grid_top + (c.y - 1) * p.board.grid_alto)) }
    else if (t.kind === 'erase') { const s = p.strokes.findLast((q) => mine(q) && strokeHit(q, x, y, 6 / cam.z)); if (s) emit('erase', s.id) }
    else if (t.kind === 'hand') {
      const q = target(x, y)
      if (q.f) { emit('mark', 0); emit('card', 0); emit('select', add ? (p.sel.includes(q.f.id) ? p.sel.filter((i) => i !== q.f!.id) : [...p.sel, q.f.id]) : [q.f.id]) }
      else { emit('select', []); emit('mark', q.m?.id ?? 0); emit('card', q.c?.id ?? 0) }
    }
  } else if (d.kind === 'figs') {
    // Con varias, se ajusta la que se ha cogido y las demás conservan la formación.
    const lead = d.from!.get(d.id!)!, to = moved.get(`f${d.id}`)!, q = p.board.grid_snap ? snap(p.board, to.x, to.y) : { x: Math.round(to.x), y: Math.round(to.y) }
    const list = [...d.from!].map(([id, o]) => ({ id, x: o.x + q.x - lead.x, y: o.y + q.y - lead.y })).filter((o) => { const f = p.figs.find((g) => g.id === o.id); return f && (f.posX !== o.x || f.posY !== o.y) })
    if (list.length) emit('move', list, false); else moved.clear()
  } else if (d.kind === 'mark') {
    const m = p.marks.find((q) => q.id === d.id), to = moved.get(`m${d.id}`)!
    if (m) { const q = m.ajustarGrid ? snapMark(p.board, m, to.x, to.y) : to; emit('moveMark', m.id, Math.round(q.x), Math.round(q.y)) }
  } else if (d.kind === 'card') {
    const q = moved.get(`c${d.id}`)!, to = inBoard(q.x, q.y)
    emit('moveCard', d.id!, Math.round(to.x), Math.round(to.y)); emit('card', d.id!)
  } else if (d.kind === 'rect' && rect) {
    const [a, b, rw, rh] = rect, W = p.board.grid_ancho, H = p.board.grid_alto
    emit('mark', 0); emit('select', visible().filter((f) => f.permiso && f.posX < a + rw && f.posX + W * f.tam > a && f.posY < b + rh && f.posY + H * f.tam > b).map((f) => f.id)); rect = null
  } else if (d.kind === 'draw' && draft) {
    const s = draft; draft = null
    if (s.geometria.length >= 4) emit('stroke', { ...s, geometria: s.tipo === 'libre' ? thin(s.geometria) : s.geometria, relleno: s.relleno && (s.tipo === 'circulo' || s.tipo === 'cuadrado') })
  } else if (d.kind === 'measure' && measuring) { const m = measuring; measuring = null; if (distance(m.ini, m.fin)) emit('measure', m.ini, m.fin) }
  if (d.kind === 'fog' && t.kind === 'fog') emit('paint', { ...t.paint, points: d.points! })
  look(); dirty()
}
const spread = () => { const [a, b] = [...touches.values()]; return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) }
const mid = () => { const v = [...touches.values()], a = v[0], b = v[1] ?? a; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }
function twice(e: MouseEvent) {
  if (p.tool.kind !== 'hand') return
  const { x, y } = at(e), q = target(x, y)
  if (q.f) emit('open', q.f.id); else if (!q.m && !q.c && x >= 0 && y >= 0 && x <= p.board.ancho_px && y <= p.board.alto_px) { ping(x, y); emit('ping', Math.round(x), Math.round(y)) }
}
function wheel(e: WheelEvent) {
  const { sx, sy } = at(e), k = e.deltaMode ? 30 : 1
  if (e.shiftKey || (!e.ctrlKey && e.deltaX)) return set({ z: cam.z, x: cam.x - (e.deltaX || e.deltaY) * k, y: cam.y - (e.deltaX ? e.deltaY : 0) * k })
  by(Math.exp(-Math.max(-150, Math.min(150, e.deltaY * k)) * (e.ctrlKey ? 0.006 : 0.0016)), sx, sy)
}
function leave() { hover = brush = ghost = null; dirty() }

// ---------- teclado ----------
const ARROW: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
function key(e: KeyboardEvent) {
  if (e.ctrlKey || e.metaKey || e.altKey) return
  const a = ARROW[e.key], own = p.figs.filter((f) => p.sel.includes(f.id) && f.permiso)
  if (a) {
    if (own.length) { const b = p.board; emit('move', own.map((f) => ({ id: f.id, x: Math.round(f.posX + a[0] * b.grid_ancho), y: Math.round(f.posY + a[1] * b.grid_alto) })), true) }
    else set({ z: cam.z, x: cam.x - a[0] * 70, y: cam.y - a[1] * 70 })
  } else if (e.key === ' ') { space = true; look() }
  else if (e.key === '+' || e.key === '=') by(1.2)
  else if (e.key === '-') by(1 / 1.2)
  else if (e.key === '0') fit()
  else if (e.key === 'Escape') { if (drag) { drag = null; drop() } else emit('cancel') }
  else if (e.key === 'Delete') emit('remove')
  else return
  e.preventDefault()
}
const keyup = (e: KeyboardEvent) => { if (e.key === ' ') { space = false; look() } }
const ro = new ResizeObserver(() => { if (p.active) size() })
onMounted(() => { ro.observe(box.value!); size() })
onBeforeUnmount(() => { ro.disconnect(); cancelAnimationFrame(frame); clearTimeout(wake); pics.clear() })
</script>
<template>
  <div ref="box" class="bc">
    <canvas ref="cv" tabindex="0" role="application" aria-label="Tablero. Flechas para mover la vista o la figura elegida, más y menos para ampliar, cero para verlo entero." :style="{ cursor }" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up" @pointerleave="leave" @dblclick="twice" @wheel.prevent="wheel" @contextmenu.prevent @keydown="key" @keyup="keyup" @blur="space = false" />
  </div>
</template>
<style scoped>
.bc { position: absolute; inset: 0; overflow: hidden } canvas { display: block; width: 100%; height: 100%; touch-action: none; outline-offset: -2px }
</style>
