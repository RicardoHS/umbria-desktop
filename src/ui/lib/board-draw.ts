import { abs } from './sanitize'
import { alpha, type Card, brush, brushAt, brushPath, cellCenter, distance, fogRects, markSize, reach, uncovered, type Board, type Cam, type Cell, type Fig, type Fog, type Mark, type Paint, type Rect, type Stroke } from './board'

export interface Measure { who: number; ini: Cell; fin: Cell; until: number }
export interface Ping { x: number; y: number; from: number }
export interface Scene {
  board: Board; figs: Fig[]; marks: Mark[]; strokes: Stroke[]; fog: FogMask; cam: Cam; w: number; h: number; dpr: number
  cards: Card[]; cardW: number; card: number; sel: Set<number>; mark: number; hover: Fig | Mark | Card | null; moved: Map<string, { x: number; y: number }>
  draft: Stroke | null; rect: [number, number, number, number] | null; measure: { ini: Cell; fin: Cell } | null; measures: Measure[]; pings: Ping[]; brush: { p: Paint; x: number; y: number } | null; ghost: { t: Mark; x: number; y: number } | null
}

type Pic = { img: CanvasImageSource | null; bad: boolean }
/** Imágenes ya reducidas a un tamaño razonable: pintar cien originales en cada fotograma sería lento. */
export class Pics {
  private all = new Map<string, Pic>()
  constructor(private ready: () => void) {}
  get(url: string, max = 256): Pic {
    let p = this.all.get(url)
    if (p) return p
    this.all.set(url, (p = { img: null, bad: false }))
    const i = new Image(), pic = p
    i.onload = async () => {
      const k = Math.min(1, max / Math.max(i.naturalWidth, i.naturalHeight, 1))
      pic.bad = false
      pic.img = max && k < 1 ? await createImageBitmap(i, { resizeWidth: Math.max(1, Math.round(i.naturalWidth * k)), resizeHeight: Math.max(1, Math.round(i.naturalHeight * k)), resizeQuality: 'high' }).catch(() => i) : i
      this.ready()
    }
    // Un corte breve de red no debe dejar el tablero sin fondo: se prueba una vez más.
    i.onerror = () => { if (pic.bad) return; pic.bad = true; this.ready(); setTimeout(() => { if (this.all.get(url) === pic) i.src = abs(url) }, 5000) }
    i.src = abs(url)
    return pic
  }
  clear() { for (const p of this.all.values()) if (p.img instanceof ImageBitmap) p.img.close(); this.all.clear() }
}

/** Alto entre ancho. Hasta que carga la imagen, la de una carta corriente. */
export function cardRatio(c: Card, pics: Pics) { const i = pics.get(c.imagenUrl, 768).img as { width?: number; height?: number } | null; return i?.width && i.height ? i.height / i.width : 1.4 }

/** La niebla se dibuja una vez en un lienzo aparte y luego solo se copia. */
export class FogMask {
  on = false
  private c = document.createElement('canvas')
  private k = 1
  private rects: Rect[] = []
  set(b: Board, f: Fog | null, pending: Paint[] = []) {
    this.on = !!f?.activa
    this.rects = f?.activa ? fogRects(f) : []
    if (!f?.activa) { this.c.width = this.c.height = 1; return }
    const W = Math.ceil(b.ancho_px), H = Math.ceil(b.alto_px)
    this.k = Math.min(1, 4096 / Math.max(W, H))
    this.c.width = Math.max(1, Math.ceil(W * this.k)); this.c.height = Math.max(1, Math.ceil(H * this.k))
    const x = this.c.getContext('2d')!
    x.fillStyle = '#000'; x.fillRect(0, 0, this.c.width, this.c.height)
    for (const [a, t, w, h] of this.rects) { const l = Math.floor(a * this.k), u = Math.floor(t * this.k); x.clearRect(l, u, Math.ceil((a + w) * this.k) - l, Math.ceil((t + h) * this.k) - u) }
    for (const p of pending) this.stamp(b, p)
  }
  stamp(b: Board, p: Paint) {
    const x = this.c.getContext('2d')!, s = brush(b, p)
    x.save(); x.scale(this.k, this.k); x.fillStyle = '#000'
    x.globalCompositeOperation = p.mode === 'descubrir' ? 'destination-out' : 'source-over'
    for (const [px, py] of brushPath(b, p)) if (p.shape === 'circulo') { x.beginPath(); x.arc(px, py, s.w / 2, 0, 7); x.fill() } else x.fillRect(px - s.w / 2, py - s.h / 2, s.w, s.h)
    x.restore()
  }
  /** ¿Está tapado ese punto? Con los rectángulos, porque leer píxeles del lienzo es lento. */
  covers(x: number, y: number) { return this.on && !uncovered(this.rects, x, y) }
  draw(x: CanvasRenderingContext2D, b: Board, a: number) { if (this.on) { x.globalAlpha = a; x.drawImage(this.c, 0, 0, b.ancho_px, b.alto_px); x.globalAlpha = 1 } }
}

export function stroke(x: CanvasRenderingContext2D, s: Stroke) {
  const g = s.geometria
  if (g.length < 4) return
  x.strokeStyle = x.fillStyle = s.color; x.lineWidth = s.grosor; x.lineCap = x.lineJoin = 'round'
  x.beginPath()
  if (s.tipo === 'circulo') x.arc(g[0], g[1], reach(g), 0, 7)
  else if (s.tipo === 'cuadrado') { const r = reach(g); x.rect(g[0] - r, g[1] - r, 2 * r, 2 * r) }
  else for (let i = 0; i + 1 < g.length; i += 2) i ? x.lineTo(g[i], g[i + 1]) : x.moveTo(g[i], g[i + 1])
  if (s.tipo === 'flecha') {
    const a = Math.atan2(g[3] - g[1], g[2] - g[0]), l = Math.max(8, 3 * s.grosor)
    for (const d of [-0.5, 0.5]) { x.moveTo(g[2], g[3]); x.lineTo(g[2] - l * Math.cos(a + d), g[3] - l * Math.sin(a + d)) }
  }
  if (s.relleno && (s.tipo === 'circulo' || s.tipo === 'cuadrado')) { x.globalAlpha = 0.25; x.fill(); x.globalAlpha = 1 }
  x.stroke()
}

const BLUE = '#4a90e2', GOLD = '#f2c66d'
/** Rótulo de tamaño fijo en pantalla, sea cual sea el zoom. */
function label(x: CanvasRenderingContext2D, z: number, text: string, px: number, py: number, o: { bg?: string; fg?: string; size?: number } = {}) {
  const lines = text.split('\n'), s = o.size ?? 12
  x.save(); x.translate(px, py); x.scale(1 / z, 1 / z)
  x.font = `600 ${s}px Inter Variable, system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'
  const w = Math.max(...lines.map((l) => x.measureText(l).width)) + 14, h = lines.length * (s + 4) + 6
  x.fillStyle = o.bg ?? '#111c'; x.beginPath(); x.roundRect(-w / 2, -h, w, h, 6); x.fill()
  x.fillStyle = o.fg ?? '#fff'; lines.forEach((l, i) => x.fillText(l, 0, -h + 3 + (s + 4) * (i + 0.5)))
  x.restore()
}

export function draw(x: CanvasRenderingContext2D, s: Scene, pics: Pics, now: number) {
  const { board: b, cam, dpr } = s, z = cam.z, gm = b.es_director
  x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, s.w * dpr, s.h * dpr)
  x.setTransform(dpr * z, 0, 0, dpr * z, dpr * cam.x, dpr * cam.y)
  const L = -cam.x / z, T = -cam.y / z, R = L + s.w / z, B = T + s.h / z
  const out = (cx: number, cy: number, r: number) => cx + r < L || cx - r > R || cy + r < T || cy - r > B

  const bg = b.url_fondo ? pics.get(b.url_fondo, 8192) : null
  if (bg?.img) x.drawImage(bg.img, 0, 0, b.ancho_px, b.alto_px)
  else { x.fillStyle = '#8883'; x.fillRect(0, 0, b.ancho_px, b.alto_px) }

  if (b.grid_mostrar && Math.min(b.grid_ancho, b.grid_alto) * z >= 5) {
    const x0 = Math.max(0, L), x1 = Math.min(b.ancho_px, R), y0 = Math.max(0, T), y1 = Math.min(b.alto_px, B)
    x.beginPath(); x.strokeStyle = b.grid_color || '#0ff'; x.lineWidth = 1 / z
    for (let i = b.grid_left + Math.ceil((x0 - b.grid_left) / b.grid_ancho) * b.grid_ancho; i <= x1; i += b.grid_ancho) { x.moveTo(i, y0); x.lineTo(i, y1) }
    for (let i = b.grid_top + Math.ceil((y0 - b.grid_top) / b.grid_alto) * b.grid_alto; i <= y1; i += b.grid_alto) { x.moveTo(x0, i); x.lineTo(x1, i) }
    x.globalAlpha = 0.55; x.stroke(); x.globalAlpha = 1
  }
  for (const t of s.strokes) stroke(x, t)
  if (gm) s.fog.draw(x, b, 0.62)

  for (const m of [...s.marks, ...(s.ghost ? [{ ...s.ghost.t, posX: s.ghost.x, posY: s.ghost.y, opacidad: 0.6 }] : [])]) {
    const at = s.moved.get(`m${m.id}`) ?? { x: m.posX, y: m.posY }, { w, h } = markSize(b, m), p = pics.get(m.imagenUrl, 512)
    if (out(at.x, at.y, w + h) || (!m.visible && !m.permiso)) continue
    x.save(); x.translate(at.x, at.y); x.rotate((m.giro * Math.PI) / 180); x.globalAlpha = m.visible ? m.opacidad : 0.3
    if (p.img) x.drawImage(p.img, -w / 2, -h / 2, w, h); else { x.fillStyle = '#c0862e'; x.fillRect(-w / 2, -h / 2, w, h) }
    x.globalAlpha = 1
    if (m.id && m.id === s.mark) { x.strokeStyle = BLUE; x.lineWidth = 2 / z; x.strokeRect(-w / 2, -h / 2, w, h) }
    x.restore()
  }

  for (const c of s.cards) {
    const at = s.moved.get(`c${c.id}`) ?? { x: c.posX, y: c.posY }, w = s.cardW, h = w * cardRatio(c, pics), p = pics.get(c.imagenUrl, 768)
    if (out(at.x, at.y, w + h)) continue
    x.save(); x.translate(at.x, at.y); x.globalAlpha = s.moved.has(`c${c.id}`) ? 0.8 : 1
    x.beginPath(); x.roundRect(-w / 2, -h / 2, w, h, w * 0.05)
    if (p.img) { x.save(); x.clip(); x.drawImage(p.img, -w / 2, -h / 2, w, h); x.restore() }
    else { x.fillStyle = '#6a4a99'; x.fill(); x.fillStyle = '#fff'; x.font = `600 ${w * 0.1}px system-ui`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(c.nombre || 'Carta', 0, 0, w * 0.9) }
    x.globalAlpha = 1; x.strokeStyle = c.id === s.card ? BLUE : '#0006'; x.lineWidth = (c.id === s.card ? 3 : 1) / z; x.stroke()
    x.restore()
  }

  for (const f of s.figs) {
    const at = s.moved.get(`f${f.id}`) ?? { x: f.posX, y: f.posY }, w = b.grid_ancho * f.tam, h = b.grid_alto * f.tam, cx = at.x + w / 2, cy = at.y + h / 2, u = Math.min(w, h)
    if (out(cx, cy, w + h)) continue
    const p = pics.get(f.personaje_img), on = s.sel.has(f.id)
    x.save(); x.translate(cx, cy); x.rotate((f.rotacion * Math.PI) / 180); x.globalAlpha = alpha(f) * (s.moved.has(`f${f.id}`) ? 0.75 : 1)
    if (p.img) x.drawImage(p.img, -w / 2, -h / 2, w, h)
    else {
      x.fillStyle = `hsl(${(f.personaje_id * 47) % 360} 45% 42%)`; x.beginPath(); x.ellipse(0, 0, w / 2.1, h / 2.1, 0, 0, 7); x.fill()
      x.fillStyle = '#fff'; x.font = `600 ${u * 0.36}px system-ui`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(f.descripcion.slice(0, 2).toUpperCase(), 0, 0)
    }
    if (f.estados.some((e) => e.eliminado)) { x.strokeStyle = '#d32f2f'; x.lineWidth = u * 0.09; x.lineCap = 'round'; x.beginPath(); x.moveTo(-w * 0.32, -h * 0.32); x.lineTo(w * 0.32, h * 0.32); x.moveTo(w * 0.32, -h * 0.32); x.lineTo(-w * 0.32, h * 0.32); x.stroke() }
    if (on) { x.globalAlpha = 1; x.strokeStyle = BLUE; x.lineWidth = 3 / z; x.strokeRect(-w / 2, -h / 2, w, h) }
    x.restore()
    if (u * z < 18) continue // de lejos los detalles solo estorban
    const dot = u * 0.13
    if (f.estados.length) { x.fillStyle = '#fff'; x.beginPath(); x.arc(cx + w / 2 - dot, cy - h / 2 + dot, dot, 0, 7); x.fill(); x.fillStyle = '#b3261e'; x.font = `700 ${dot * 1.5}px system-ui`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(f.estados.length), cx + w / 2 - dot, cy - h / 2 + dot * 1.08) }
    if (f.numero > 0) { x.fillStyle = '#000c'; x.fillRect(cx - w / 2, cy - h / 2, dot * 2.2, dot * 2); x.fillStyle = '#fff'; x.font = `700 ${dot * 1.5}px system-ui`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(f.numero), cx - w / 2 + dot * 1.1, cy - h / 2 + dot * 1.08) }
    if (f.permiso && f.vida_maxima && f.vida_actual !== null) {
      const k = Math.min(1, Math.max(0, f.vida_actual / f.vida_maxima))
      x.fillStyle = '#000b'; x.fillRect(cx - w * 0.42, cy + h / 2 - u * 0.12, w * 0.84, u * 0.08)
      x.fillStyle = k > 0.5 ? '#43a868' : k > 0.25 ? '#e0a526' : '#d6453b'; x.fillRect(cx - w * 0.42, cy + h / 2 - u * 0.12, w * 0.84 * k, u * 0.08)
    }
    if (f.finalizada) { x.fillStyle = '#1b7f4a'; x.beginPath(); x.arc(cx + w / 2 - dot, cy + h / 2 - dot * 2.2, dot, 0, 7); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = dot * 0.28; x.beginPath(); x.moveTo(cx + w / 2 - dot * 1.5, cy + h / 2 - dot * 2.2); x.lineTo(cx + w / 2 - dot * 1.1, cy + h / 2 - dot * 1.8); x.lineTo(cx + w / 2 - dot * 0.5, cy + h / 2 - dot * 2.6); x.stroke() }
  }
  // Para los jugadores la niebla tapa también a las figuras.
  if (!gm) s.fog.draw(x, b, 1)

  if (s.draft) stroke(x, s.draft)
  const line = (ini: Cell, fin: Cell, dash: boolean, a = 1) => {
    const p = cellCenter(b, ini), q = cellCenter(b, fin), n = distance(ini, fin)
    x.globalAlpha = a
    for (const c of [p, q]) { x.fillStyle = '#fff4'; x.fillRect(c.x - b.grid_ancho / 2, c.y - b.grid_alto / 2, b.grid_ancho, b.grid_alto) }
    x.setLineDash(dash ? [10 / z, 7 / z] : []); x.lineCap = 'round'
    for (const [w, c] of [[6, '#000'], [3, '#fff']] as const) { x.strokeStyle = c; x.lineWidth = w / z; x.beginPath(); x.moveTo(p.x, p.y); x.lineTo(q.x, q.y); x.stroke() }
    x.setLineDash([])
    label(x, z, `${n} ${n === 1 ? 'casilla' : 'casillas'}`, (p.x + q.x) / 2, (p.y + q.y) / 2 - 8 / z, { bg: GOLD, fg: '#161616', size: 13 })
    x.globalAlpha = 1
  }
  for (const m of s.measures) line(m.ini, m.fin, false, Math.min(1, Math.max(0, (m.until - now) / 1000)))
  if (s.measure) line(s.measure.ini, s.measure.fin, true)
  for (const p of s.pings) { const k = (now - p.from) / 1400; x.strokeStyle = GOLD; x.globalAlpha = Math.max(0, 1 - k); x.lineWidth = 4 / z; x.beginPath(); x.arc(p.x, p.y, (8 + 46 * k) / z, 0, 7); x.stroke(); x.fillStyle = GOLD; x.beginPath(); x.arc(p.x, p.y, 6 / z, 0, 7); x.fill(); x.globalAlpha = 1 }
  if (s.rect) { x.fillStyle = `${BLUE}26`; x.strokeStyle = BLUE; x.lineWidth = 2 / z; x.fillRect(...s.rect); x.strokeRect(...s.rect) }
  if (s.brush) {
    const { p } = s.brush, [cx, cy] = brushAt(b, p, s.brush.x, s.brush.y), k = brush(b, p)
    x.strokeStyle = p.mode === 'descubrir' ? '#58d6ff' : '#ffaa55'; x.fillStyle = `${x.strokeStyle}33`; x.lineWidth = 2 / z; x.beginPath()
    if (p.shape === 'circulo') x.arc(cx, cy, k.w / 2, 0, 7); else x.rect(cx - k.w / 2, cy - k.h / 2, k.w, k.h)
    x.fill(); x.stroke()
  }
  const h = s.hover
  if (h && !s.moved.size) {
    if ('personaje_id' in h) {
      const life = h.permiso && h.vida_maxima ? `\n${h.vida_actual} / ${h.vida_maxima}` : '', st = h.estados.map((e) => e.descripcion).join(', ')
      label(x, z, `${h.descripcionCompleta}${life}${st ? `\n${st}` : ''}`, h.posX + (b.grid_ancho * h.tam) / 2, h.posY - 6 / z)
    } else if ('carta_id' in h) { if (h.nombre) label(x, z, h.nombre, h.posX, h.posY - (s.cardW * cardRatio(h, pics)) / 2 - 6 / z) }
    else label(x, z, h.descripcion, h.posX, h.posY - markSize(b, h).h / 2 - 6 / z)
  }
}
