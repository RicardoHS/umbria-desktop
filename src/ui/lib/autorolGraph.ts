import type { GLink, GScene } from './autorol'

export type Dir = 'TB' | 'LR'
export interface Node { id: number; x: number; y: number; layer: number }
export interface Edge { id: number; a: number; b: number; d: string; back: boolean; mx: number; my: number }
export interface Layout { nodes: Map<number, Node>; edges: Edge[]; w: number; h: number }
export const NODE = { w: 172, h: 46 }

interface Slot { key: string; id: number; size: number; at: number; up: Slot[]; down: Slot[] }

/**
 * Coloca las escenas en capas para que la historia avance siempre en la misma dirección:
 * 1) se apartan los enlaces que vuelven atrás; 2) cada escena va una capa después de la última que llega a ella;
 * 3) los enlaces largos reservan sitio en las capas que cruzan; 4) cada capa se ordena según sus vecinas y se centra.
 */
export function layout(scenes: GScene[], links: GLink[], starts: number[], dir: Dir = 'TB'): Layout {
  const ids = new Set(scenes.map((s) => s.id)), flow = links.filter((l): l is GLink & { b: number } => l.b != null && ids.has(l.a) && ids.has(l.b))
  const out = new Map<number, Set<number>>(), into = new Map<number, number>()
  for (const l of flow) if (l.a !== l.b) { if (!out.has(l.a)) out.set(l.a, new Set()); if (!out.get(l.a)!.has(l.b)) { out.get(l.a)!.add(l.b); into.set(l.b, (into.get(l.b) ?? 0) + 1) } }
  const alone = scenes.filter((s) => !out.has(s.id) && !into.has(s.id) && !starts.includes(s.id)), lone = new Set(alone.map((s) => s.id))

  // 1. Recorrido en profundidad, sin recursión: una historia lineal de mil escenas desbordaría la pila.
  const mark = new Map<number, 1 | 2>(), back = new Set<string>(), post: number[] = []
  const order = [...starts.filter((s) => ids.has(s)), ...scenes.filter((s) => !into.has(s.id)).map((s) => s.id), ...scenes.map((s) => s.id)]
  for (const root of order) {
    if (mark.has(root) || lone.has(root)) continue
    const stack: [number, Iterator<number>][] = [[root, (out.get(root) ?? new Set()).values()]]
    mark.set(root, 1)
    while (stack.length) {
      const [v, it] = stack[stack.length - 1], nx = it.next()
      if (nx.done) { mark.set(v, 2); post.push(v); stack.pop(); continue }
      const m = mark.get(nx.value)
      if (m === 1) back.add(`${v}>${nx.value}`)
      else if (!m) { mark.set(nx.value, 1); stack.push([nx.value, (out.get(nx.value) ?? new Set()).values()]) }
    }
  }
  // 2. Camino más largo, en orden topológico.
  const layer = new Map<number, number>()
  for (const v of post.reverse()) { const l = layer.get(v) ?? 0; layer.set(v, l); for (const w of out.get(v) ?? []) if (!back.has(`${v}>${w}`)) layer.set(w, Math.max(layer.get(w) ?? 0, l + 1)) }

  // 3. Huecos para los enlaces que saltan capas.
  const tb = dir === 'TB', size = tb ? NODE.w : NODE.h, depth = tb ? NODE.h : NODE.w, gap = tb ? 22 : 16, step = depth + (tb ? 74 : 90)
  const rows: Slot[][] = [], slot = new Map<number, Slot>(), chain = new Map<string, Slot[]>()
  const put = (l: number, id: number, key: string, sz: number) => { const s: Slot = { key, id, size: sz, at: 0, up: [], down: [] }; (rows[l] ??= []).push(s); return s }
  for (const [v, l] of layer) slot.set(v, put(l, v, `n${v}`, size))
  for (let i = 0; i < rows.length; i++) rows[i] ??= []
  const join = (a: Slot, b: Slot) => { a.down.push(b); b.up.push(a) }
  for (const [v, set] of out) for (const w of set) {
    if (back.has(`${v}>${w}`)) continue
    const a = layer.get(v)!, b = layer.get(w)!, path = [slot.get(v)!]
    // Un salto enorme no merece un hueco en cada capa.
    if (b - a <= 12) for (let l = a + 1; l < b; l++) path.push(put(l, 0, `d${v}-${w}-${l}`, 10))
    path.push(slot.get(w)!)
    if (b - a <= 12) for (let i = 1; i < path.length; i++) join(path[i - 1], path[i])
    chain.set(`${v}>${w}`, path)
  }

  // 4. Orden por la media de las vecinas y, después, posición lo más cerca posible de ellas sin solaparse.
  const mean = (l: Slot[], own: number) => (l.length ? l.reduce((n, s) => n + s.at, 0) / l.length : own)
  const pack = (row: Slot[]) => { let x = 0; for (const s of row) { s.at = x + s.size / 2; x += s.size + gap } const half = x / 2; for (const s of row) s.at -= half }
  rows.forEach(pack)
  for (let k = 0; k < 8; k++) {
    const down = k % 2 === 0
    for (let i = 0; i < rows.length; i++) { const row = rows[down ? i : rows.length - 1 - i], want = new Map(row.map((s) => [s, mean(down ? s.up : s.down, s.at)])); row.sort((a, b) => want.get(a)! - want.get(b)!); pack(row) }
  }
  for (let k = 0; k < 10; k++) for (let i = 0; i < rows.length; i++) {
    const row = rows[k % 2 ? rows.length - 1 - i : i], want = row.map((s) => mean(k % 2 ? s.down : s.up, s.at)), n = row.length, sep = (j: number) => (row[j].size + row[j + 1].size) / 2 + gap
    const lo = [...want], hi = [...want]
    for (let j = 1; j < n; j++) lo[j] = Math.max(lo[j], lo[j - 1] + sep(j - 1))
    for (let j = n - 2; j >= 0; j--) hi[j] = Math.min(hi[j], hi[j + 1] - sep(j))
    row.forEach((s, j) => { s.at = (lo[j] + hi[j]) / 2 }) // la media de dos repartos sin solapes tampoco los tiene
  }

  // Coordenadas finales, con las escenas sueltas en una rejilla aparte.
  let min = Infinity, max = -Infinity
  for (const row of rows) for (const s of row) { min = Math.min(min, s.at - s.size / 2); max = Math.max(max, s.at + s.size / 2) }
  if (!rows.length) { min = 0; max = 0 }
  const nodes = new Map<number, Node>(), pos = (along: number, l: number) => (tb ? { x: along - min, y: l * step + depth / 2 } : { x: l * step + depth / 2, y: along - min })
  for (const [v, s] of slot) nodes.set(v, { id: v, layer: layer.get(v)!, ...pos(s.at, layer.get(v)!) })
  let w = tb ? max - min : rows.length * step, h = tb ? rows.length * step : max - min
  if (alone.length) {
    const cols = Math.max(3, Math.min(8, Math.ceil(Math.sqrt(alone.length)))), top = rows.length ? h + 40 : 0
    alone.forEach((s, i) => nodes.set(s.id, { id: s.id, layer: -1, x: (i % cols) * (NODE.w + 22) + NODE.w / 2, y: top + Math.floor(i / cols) * (NODE.h + 22) + NODE.h / 2 }))
    w = Math.max(w, Math.min(cols, alone.length) * (NODE.w + 22)); h = top + Math.ceil(alone.length / cols) * (NODE.h + 22)
  }

  const r = (n: number) => Math.round(n * 10) / 10, half = depth / 2
  const edges = flow.map((l): Edge => {
    const a = nodes.get(l.a)!, b = nodes.get(l.b)!, path = chain.get(`${l.a}>${l.b}`)
    if (!path) { // vuelve atrás: sale por un lado y rodea las escenas
      const p = tb ? [a.x + NODE.w / 2, a.y, b.x + NODE.w / 2, b.y] : [a.x, a.y + NODE.h / 2, b.x, b.y + NODE.h / 2], o = 46 + Math.min(120, Math.abs(tb ? a.y - b.y : a.x - b.x) / 8)
      const far = tb ? Math.max(p[0], p[2]) + o : Math.max(p[1], p[3]) + o, c = tb ? `${r(far)} ${r(p[1])} ${r(far)} ${r(p[3])}` : `${r(p[0])} ${r(far)} ${r(p[2])} ${r(far)}`
      return { id: l.id, a: l.a, b: l.b, back: true, d: `M${r(p[0])} ${r(p[1])}C${c} ${r(p[2])} ${r(p[3])}`, mx: tb ? far - o / 4 : (p[0] + p[2]) / 2, my: tb ? (p[1] + p[3]) / 2 : far - o / 4 }
    }
    const L = a.layer, pts = path.map((s, i) => pos(s.at, i === path.length - 1 ? b.layer : L + i)), first = pts[0], last = pts[pts.length - 1]
    if (tb) { first.y += half; last.y -= half } else { first.x += half; last.x -= half }
    let d = `M${r(first.x)} ${r(first.y)}`
    for (let i = 1; i < pts.length; i++) { const p = pts[i - 1], q = pts[i]; d += tb ? `C${r(p.x)} ${r((p.y + q.y) / 2)} ${r(q.x)} ${r((p.y + q.y) / 2)} ${r(q.x)} ${r(q.y)}` : `C${r((p.x + q.x) / 2)} ${r(p.y)} ${r((p.x + q.x) / 2)} ${r(q.y)} ${r(q.x)} ${r(q.y)}` }
    const m = Math.floor((pts.length - 1) / 2), p = pts[m], q = pts[m + 1]
    return { id: l.id, a: l.a, b: l.b, back: false, d, mx: (p.x + q.x) / 2, my: (p.y + q.y) / 2 }
  })
  return { nodes, edges, w, h }
}
