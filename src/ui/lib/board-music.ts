/** Música que dirección pone en un tablero: qué suena y por dónde va, igual para todos. */
export interface MusicTrack { id: number; titulo: string; tipo: string; youtube_id?: string | null; url?: string | null; repetir?: boolean; duracion_ms?: number | null }
export interface MusicState { pausada: boolean; pista: MusicTrack | null; playlist: any; iniciada_en: number | null; posicion_ms: number; modo: string | null }

export function position(s: MusicState, now = Date.now()): number {
  const a = Math.max(0, Number(s.posicion_ms) || 0), from = Number(s.iniciada_en)
  return s.pausada || !Number.isFinite(from) || from <= 0 ? a : Math.max(a, now - from)
}
/** El mismo aviso puede llegar dos veces: por la respuesta y por la conexión en directo. */
export const same = (a: MusicState | null, b: MusicState, now = Date.now()) =>
  !!a && (a.pista?.id ?? 0) === (b.pista?.id ?? 0) && !!a.pausada === !!b.pausada && Math.abs(position(a, now) - position(b, now)) <= 1500
/** Al acabar una pista, solo dirección manda la siguiente: si lo hicieran todos, se saltarían varias. */
export const after = (s: MusicState): 'play' | 'siguiente' | '' => (s.pista?.repetir ? 'play' : s.modo === 'secuencial' ? 'siguiente' : '')
export const state = (d: any): MusicState | null => (d && typeof d === 'object' ? { ...d, pausada: !!d.pausada, pista: d.pista?.id ? d.pista : null, posicion_ms: Number(d.posicion_ms) || 0 } : null)
