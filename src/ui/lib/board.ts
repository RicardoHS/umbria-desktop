/** Tipos y cálculos del tablero, sin interfaz: así se pueden probar. Las coordenadas son píxeles del fondo. */
export interface State { id: number; descripcion: string; eliminado?: boolean; estado_origen_id?: number; turno_final?: number; duracion?: number; duracion_estandar?: number }
export interface Fig {
  id: number; participante_id: number; personaje_id: number; descripcion: string; descripcionCompleta: string; personaje_img: string; posX: number; posY: number; tam: number; rotacion: number
  visible: boolean; visibilidad: 'visible' | 'invisible' | 'transparente'; transparencia: number; permiso: boolean; puede_ver_ficha: boolean; finalizada: boolean; estados: State[]
  vida_actual: number | null; vida_maxima: number | null; numero: number; grupo_id: number; en_tablero?: boolean
}
export interface Mark { id: number; descripcion: string; imagenUrl: string; posX: number; posY: number; ancho: number; alto: number; tam: number; giro: number; opacidad: number; visible: boolean; permiso: boolean; fijo: boolean; ajustarGrid: boolean }
export interface Template { id: number; descripcion: string; imagenUrl?: string; ancho: number; alto: number; soloDirector: boolean; ajustarGrid: boolean; coleccionId?: number; coleccionNombre?: string; oficial?: boolean; puedeEditar?: boolean }
export interface Card { id: number; carta_id: number; mazo_id: number; usuario_id: number; posX: number; posY: number; imagenUrl: string; nombre: string }
export type Shape = 'libre' | 'linea' | 'flecha' | 'circulo' | 'cuadrado'
export interface Stroke { id: number; tipo: Shape; color: string; grosor: number; relleno: boolean; geometria: number[]; usuario_id?: number }
export interface Board {
  id: number; titulo: string; partida_id: number; escena_id: number; combate_id: number; turnos?: number; es_director: boolean; participante: boolean; usuario_id: number; ancho_px: number; alto_px: number
  grid_ancho: number; grid_alto: number; grid_left: number; grid_top: number; grid_color: string; grid_mostrar: boolean; grid_snap: boolean; url_fondo: string; tipo_fondo: 'F' | 'B' | 'U'
  fondo_biblioteca_id?: number; fondo_biblioteca_titulo?: string; url_biblioteca?: string; imagenURL?: string; marcadores: Template[]; marcadoresPosicion: Mark[]; estados: State[]; otrosTableros: { id: number; titulo: string }[]
}
export interface Turn { numero: number; iniciativas: { id: number; descripcion: string; numero: number; acciones: Fig[] }[] }
export interface Fog { activa: boolean; revision: number; geometria: { w: number; h: number; components?: { rows?: [number, number[]][] }[] } }
export interface Paint { mode: 'descubrir' | 'cubrir'; shape: 'cuadrado' | 'circulo'; w: number; h: number; snap: boolean; points: [number, number][] }
export interface Cell { x: number; y: number }
export interface Cam { x: number; y: number; z: number }
export type Rect = [number, number, number, number]
type Grid = Pick<Board, 'grid_ancho' | 'grid_alto' | 'grid_left' | 'grid_top'>

const num = (v: unknown, d = 0) => { const x = Number(v); return v === null || v === '' || !Number.isFinite(x) ? d : x }
/** El servidor devuelve como texto lo que se le acaba de enviar en un formulario. */
export const mark = (m: any): Mark => ({ ...m, posX: num(m.posX), posY: num(m.posY), ancho: num(m.ancho, 1), alto: num(m.alto, 1), tam: num(m.tam, 1), giro: num(m.giro), opacidad: num(m.opacidad, 1), visible: m.visible !== false && m.visible !== 'false' })
export const card = (c: any): Card => ({ ...c, posX: num(c.posX), posY: num(c.posY) })
export const fig = (f: any): Fig => ({ ...f, posX: num(f.posX), posY: num(f.posY), tam: num(f.tam, 1), rotacion: num(f.rotacion), visibilidad: f.visibilidad || (f.visible === false ? 'invisible' : 'visible'), transparencia: num(f.transparencia, 50), estados: f.estados ?? [] })
export const board = (b: any): Board => ({
  ...b, ancho_px: num(b.ancho_px, 200), alto_px: num(b.alto_px, 200), grid_ancho: Math.max(1, num(b.grid_ancho, 50)), grid_alto: Math.max(1, num(b.grid_alto, 50)), grid_left: num(b.grid_left), grid_top: num(b.grid_top),
  marcadores: b.marcadores ?? [], marcadoresPosicion: (b.marcadoresPosicion ?? []).map(mark), estados: b.estados ?? [], otrosTableros: b.otrosTableros ?? [],
})
export const figures = (t: Turn | null | undefined): Fig[] => (t?.iniciativas ?? []).flatMap((i) => i.acciones.map(fig))

/** Lo que no debe verse no se pinta ni se nombra, aunque el servidor lo envíe. */
export const seen = (f: Fig, gm: boolean) => gm || f.permiso || f.visibilidad !== 'invisible'
export const alpha = (f: Fig) => (f.visibilidad === 'transparente' ? 1 - f.transparencia / 100 : f.visibilidad === 'invisible' ? 0.45 : 1)

/** La casilla se cuenta desde la esquina de la figura, también con tamaños distintos de 1. */
export const snap = (g: Grid, x: number, y: number) => ({ x: Math.round(g.grid_left + Math.round((x - g.grid_left) / g.grid_ancho) * g.grid_ancho), y: Math.round(g.grid_top + Math.round((y - g.grid_top) / g.grid_alto) * g.grid_alto) })
export const markSize = (g: Grid, m: Pick<Mark, 'ancho' | 'alto' | 'tam'>) => ({ w: g.grid_ancho * (m.ancho + m.tam - 1), h: g.grid_alto * (m.alto + m.tam - 1) })
/** Los marcadores guardan su centro, no la esquina. */
export const snapMark = (g: Grid, m: Mark, x: number, y: number) => { const s = markSize(g, m), p = snap(g, x - s.w / 2, y - s.h / 2); return { x: Math.round(p.x + s.w / 2), y: Math.round(p.y + s.h / 2) } }
export const cellAt = (g: Grid, x: number, y: number): Cell => ({ x: Math.floor((x - g.grid_left) / g.grid_ancho) + 1, y: Math.floor((y - g.grid_top) / g.grid_alto) + 1 })
export const cellCenter = (g: Grid, c: Cell) => ({ x: g.grid_left + (c.x - 0.5) * g.grid_ancho, y: g.grid_top + (c.y - 0.5) * g.grid_alto })
/** Como en la web: se cuenta casilla a casilla, sin diagonales. */
export const distance = (a: Cell, b: Cell) => Math.abs(b.x - a.x) + Math.abs(b.y - a.y)
export const figCell = (g: Grid, f: Fig) => cellAt(g, f.posX + 1, f.posY + 1)

export const ZOOM: [number, number] = [0.1, 4]
export const clampZoom = (z: number) => Math.min(ZOOM[1], Math.max(ZOOM[0], z))
/** Amplía dejando quieto el punto de la pantalla (px, py). */
export function zoomAt(c: Cam, factor: number, px: number, py: number): Cam {
  const z = clampZoom(c.z * factor), k = z / c.z
  return { z, x: px - (px - c.x) * k, y: py - (py - c.y) * k }
}
export function fit(b: Pick<Board, 'ancho_px' | 'alto_px'>, w: number, h: number, pad = 24): Cam {
  const z = clampZoom(Math.min((w - pad * 2) / b.ancho_px, (h - pad * 2) / b.alto_px, 1.5))
  return { z, x: (w - b.ancho_px * z) / 2, y: (h - b.alto_px * z) / 2 }
}
/** Siempre queda a la vista un trozo de tablero. */
export const keep = (c: Cam, b: Pick<Board, 'ancho_px' | 'alto_px'>, w: number, h: number, m = 80): Cam => ({ z: c.z, x: Math.min(w - m, Math.max(m - b.ancho_px * c.z, c.x)), y: Math.min(h - m, Math.max(m - b.alto_px * c.z, c.y)) })

/** Zonas descubiertas. Llegan fila a fila; las filas iguales seguidas se juntan en un rectángulo. */
export function fogRects(f: Fog | null): Rect[] {
  const out: Rect[] = []
  for (const c of f?.geometria?.components ?? []) {
    let open = new Map<string, Rect>(), last = -2
    for (const [y, spans] of c.rows ?? []) {
      const next = new Map<string, Rect>()
      for (let i = 0; i + 1 < spans.length; i += 2) {
        const k = `${spans[i]}:${spans[i + 1]}`, r = y === last + 1 ? open.get(k) : undefined
        if (r) { r[3]++; next.set(k, r) } else { const q: Rect = [spans[i], y, spans[i + 1] - spans[i], 1]; out.push(q); next.set(k, q) }
      }
      open = next; last = y
    }
  }
  return out
}
export const uncovered = (rects: Rect[], x: number, y: number) => rects.some(([a, b, w, h]) => x >= a && y >= b && x < a + w && y < b + h)
export const brush = (g: Grid, p: Pick<Paint, 'shape' | 'w' | 'h'>) => { const w = g.grid_ancho * p.w; return { w, h: p.shape === 'circulo' ? w : g.grid_alto * p.h } }
export function brushAt(g: Grid, p: Paint, x: number, y: number): [number, number] {
  if (!p.snap) return [Math.round(x), Math.round(y)]
  const s = brush(g, p), hw = s.w / 2, hh = (g.grid_alto * (p.shape === 'circulo' ? p.w : p.h)) / 2
  return [g.grid_left + Math.round((x - g.grid_left - hw) / g.grid_ancho) * g.grid_ancho + hw, g.grid_top + Math.round((y - g.grid_top - hh) / g.grid_alto) * g.grid_alto + hh]
}
/** Puntos intermedios de una pincelada, para que no queden huecos al mover deprisa. */
export function brushPath(g: Grid, p: Paint): [number, number][] {
  const s = brush(g, p), step = Math.max(1, Math.floor(Math.min(s.w, s.h, ...(p.snap ? [g.grid_ancho * 8, g.grid_alto * 8] : [])) / 16)), out: [number, number][] = []
  p.points.forEach((q, i) => {
    const a = p.points[i - 1] ?? q, k = Math.max(1, Math.ceil(Math.hypot(q[0] - a[0], q[1] - a[1]) / step))
    for (let j = i ? 1 : k; j <= k; j++) out.push(brushAt(g, p, a[0] + ((q[0] - a[0]) * j) / k, a[1] + ((q[1] - a[1]) * j) / k))
  })
  return out
}
/** Quita puntos que están en la recta entre sus vecinos: menos datos que enviar. */
export function thin(pts: number[]): number[] {
  const out = pts.slice(0, 2)
  for (let i = 2; i + 3 < pts.length; i += 2) {
    const [ax, ay] = out.slice(-2), dx = pts[i + 2] - ax, dy = pts[i + 3] - ay, len = Math.hypot(dx, dy)
    if (!len || Math.abs((pts[i] - ax) * dy - (pts[i + 1] - ay) * dx) / len > 0.8) out.push(pts[i], pts[i + 1])
  }
  return pts.length > 2 ? [...out, ...pts.slice(-2)] : out
}

const segDist = (x: number, y: number, a: number, b: number, c: number, d: number) => {
  const l = (c - a) ** 2 + (d - b) ** 2, t = l ? Math.min(1, Math.max(0, ((x - a) * (c - a) + (y - b) * (d - b)) / l)) : 0
  return Math.hypot(x - a - t * (c - a), y - b - t * (d - b))
}
/** Círculo y cuadrado se guardan como centro y borde. */
export const reach = (g: number[]) => Math.max(Math.abs(g[2] - g[0]), Math.abs(g[3] - g[1]))
export function strokeHit(s: Stroke, x: number, y: number, tol = 6): boolean {
  const g = s.geometria, t = tol + s.grosor / 2
  if (s.tipo === 'circulo') { const d = Math.hypot(x - g[0], y - g[1]), r = reach(g); return s.relleno ? d <= r + t : Math.abs(d - r) <= t }
  if (s.tipo === 'cuadrado') { const d = Math.max(Math.abs(x - g[0]), Math.abs(y - g[1])), r = reach(g); return s.relleno ? d <= r + t : Math.abs(d - r) <= t }
  for (let i = 0; i + 3 < g.length; i += 2) if (segDist(x, y, g[i], g[i + 1], g[i + 2], g[i + 3]) <= t) return true
  return false
}
const inside = (x: number, y: number, cx: number, cy: number, w: number, h: number, deg: number) => {
  const a = (-deg * Math.PI) / 180, dx = x - cx, dy = y - cy
  return Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) <= w / 2 && Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) <= h / 2
}
export const figAt = (g: Grid, figs: Fig[], x: number, y: number) => figs.findLast((f) => inside(x, y, f.posX + (g.grid_ancho * f.tam) / 2, f.posY + (g.grid_alto * f.tam) / 2, g.grid_ancho * f.tam, g.grid_alto * f.tam, f.rotacion))
export const markAt = (g: Grid, marks: Mark[], x: number, y: number) => marks.findLast((m) => { const s = markSize(g, m); return inside(x, y, m.posX, m.posY, s.w, s.h, m.giro) })

/** El servidor responde 200 con un «mensaje» cuando rechaza algo. `key` es el dato que llega si ha ido bien. */
export function said<T = any>(r: any, key?: string): T {
  const ok = key ? r && r[key] !== undefined && r[key] !== null : !r?.mensaje || /^ok\.?$/i.test(r.mensaje)
  if (!ok) throw new Error(r?.mensaje || 'El servidor no ha aceptado el cambio.')
  return r
}
/** La carta de encima en un punto. `ratio`: alto entre ancho de su imagen. */
export const cardAt = (cards: Card[], width: number, ratio: (c: Card) => number, x: number, y: number) => cards.findLast((c) => Math.abs(x - c.posX) <= width / 2 && Math.abs(y - c.posY) <= (width * ratio(c)) / 2)
/** «+3», «-2» o «7»: suma, resta o fija la vida. */
export function lifeInput(text: string, now: number): number | null {
  const m = /^\s*([+-]?)\s*(\d{1,6})\s*$/.exec(text)
  return m ? (m[1] === '+' ? now + +m[2] : m[1] === '-' ? now - +m[2] : +m[2]) : null
}
