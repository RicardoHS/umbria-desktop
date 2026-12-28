import type { Role } from './types'

export const MOVES = '/partidas/api/get-ultimos-movimientos'
/** Una escena en la que los demás esperan a que escribas. */
export interface Turn { id: number; title: string; game: number; gameTitle: string; image: string; role: Role; last: string; days: number; limit: number; late: boolean }
/** Aplazada hasta una hora, o hasta que escriba otra persona. */
export type Snoozed = Record<number, { until: number; last: string }>

export function toTurns(data: any): Turn[] {
  return (data?.escenas ?? []).filter((e: any) => e.pendiente && !e.silenciada && e.id && e.partida?.id).map((e: any) => ({
    id: Number(e.id), title: e.titulo || 'Escena', game: Number(e.partida.id), gameTitle: e.partida.titulo ?? '', image: e.partida.url_imagen ?? '', role: e.rol, last: e.ultimo_en_escribir ?? '',
    days: Math.max(0, Number(e.dias_espera ?? e.dias_ultimo_mensaje) || 0), limit: Number(e.plazo) || 0, late: !!e.supera_plazo,
  })).sort((a: Turn, b: Turn) => Number(b.late) - Number(a.late) || b.days - a.days)
}
export const awake = (t: Turn[], z: Snoozed, now = Date.now()) => t.filter((x) => !(z[x.id] && z[x.id].until > now && z[x.id].last === x.last))

/** Qué recordar ahora. Cada escena, como mucho una vez al día y solo cuando lleva `after` días esperando o se pasa del plazo de la partida. */
export function due(turns: Turn[], told: Record<number, string>, after: number, now = new Date()): { due: Turn[]; told: Record<number, string> } {
  const day = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`
  const l = turns.filter((t) => (t.days >= after || t.late) && told[t.id] !== day)
  // Lo que ya no espera se olvida, para no acumularlo.
  const keep = Object.fromEntries(Object.entries(told).filter(([id]) => turns.some((t) => t.id === Number(id))))
  return { due: l, told: { ...keep, ...Object.fromEntries(l.map((t) => [t.id, day])) } }
}
