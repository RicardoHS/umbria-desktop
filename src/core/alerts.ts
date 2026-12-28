export interface Alerts {
  on: boolean; pm: boolean; sound: boolean
  /** Mostrar el nombre de la partida y la escena; si no, un aviso genérico para pantallas compartidas. */
  preview: boolean
  quiet: { on: boolean; from: string; to: string }
  games: number[]; scenes: number[]
  /** Recordar las escenas que esperan respuesta desde hace unos días. */
  turns: { on: boolean; after: number }
}
export const ALERTS: Alerts = { on: true, pm: true, sound: true, preview: true, quiet: { on: false, from: '23:00', to: '08:00' }, games: [], scenes: [], turns: { on: true, after: 3 } }
export interface Arrival { game: number; gameTitle: string; scene: number; title: string; n: number }
export interface Notice { title: string; body: string; open: { kind: string; game?: number; scene?: number; title: string } }

/** Un solo aviso con todo lo que espera, nunca uno por escena. */
export function turnNotice(due: { id: number; title: string; game: number; gameTitle: string; days: number }[], a: Alerts, now = new Date()): Notice | null {
  const l = due.filter((t) => !a.games.includes(t.game) && !a.scenes.includes(t.id))
  if (!a.on || !a.turns.on || !l.length || isQuiet(a.quiet, now)) return null
  const home = { kind: 'home', title: 'Inicio' }
  if (!a.preview) return { title: 'Te toca escribir', body: l.length === 1 ? 'Una escena espera tu respuesta' : `${l.length} escenas esperan tu respuesta`, open: home }
  if (l.length === 1) return { title: `Te toca en ${l[0].gameTitle}`, body: `${l[0].title} · ${l[0].days} ${l[0].days === 1 ? 'día' : 'días'} esperando`, open: { kind: 'scene', game: l[0].game, scene: l[0].id, title: l[0].title } }
  return { title: `${l.length} escenas esperan tu respuesta`, body: l.slice(0, 3).map((t) => t.title).join(', ') + (l.length > 3 ? '…' : ''), open: home }
}
const minutes = (s: string) => { const [h, m] = s.split(':').map(Number); return h * 60 + (m || 0) }
export function isQuiet(q: Alerts['quiet'], d: Date) {
  if (!q.on) return false
  const t = d.getHours() * 60 + d.getMinutes(), a = minutes(q.from), b = minutes(q.to)
  return a <= b ? t >= a && t < b : t >= a || t < b // la franja puede cruzar la medianoche
}
/** Qué avisos mostrar. Muchos a la vez se resumen en uno: nadie quiere quince globos al volver del trabajo. */
export function notices(arrived: Arrival[], a: Alerts, now = new Date()): Notice[] {
  if (!a.on || isQuiet(a.quiet, now)) return []
  const l = arrived.filter((x) => !a.games.includes(x.game) && !a.scenes.includes(x.scene))
  const count = (n: number) => `${n} ${n === 1 ? 'mensaje nuevo' : 'mensajes nuevos'}`, total = l.reduce((s, x) => s + x.n, 0)
  if (!l.length) return []
  if (!a.preview) return [{ title: 'Umbría', body: count(total), open: { kind: 'home', title: 'Inicio' } }]
  if (l.length > 3) return [{ title: count(total), body: [...new Set(l.map((x) => x.gameTitle))].join(', '), open: { kind: 'home', title: 'Inicio' } }]
  return l.map((x) => ({ title: x.gameTitle, body: `${x.title} · ${count(x.n)}`, open: { kind: 'scene', game: x.game, scene: x.scene, title: x.title } }))
}
