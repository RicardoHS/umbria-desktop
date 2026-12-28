export const KINDS = { pj: 'Protagonistas', pnj: 'Otros personajes', lugar: 'Lugares', pista: 'Pistas', objeto: 'Objetos', grupo: 'Grupos', nota: 'Notas' } as const
export type WikiKind = keyof typeof KINDS
/** Dónde se menciona: un mensaje concreto, con la frase que se apuntó. */
export interface Ref { scene: number; msg: number; who?: string; quote?: string }
export interface Entry { id: string; game: number; kind: WikiKind; name: string; aliases: string[]; text: string; image?: string; char?: number; refs: Ref[]; solved?: boolean; updated: number }

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
export interface Matcher { re: RegExp; of(word: string): string | undefined }
/** Reconoce en un texto los nombres de la enciclopedia, sin distinguir tildes ni mayúsculas y por palabras enteras. Gana el nombre más largo. */
export function matcher(entries: Pick<Entry, 'id' | 'name' | 'aliases'>[]): Matcher | null {
  const by = new Map<string, string>()
  for (const e of entries) for (const n of [e.name, ...e.aliases]) { const k = fold(n.trim()); if (k.length >= 3 && !by.has(k)) by.set(k, e.id) }
  if (!by.size) return null
  // Cada letra acepta su versión con tilde: el texto se compara tal cual está escrito.
  const loose = (s: string) => [...s].map((c) => ({ a: '[aáàâä]', e: '[eéèêë]', i: '[iíìîï]', o: '[oóòôö]', u: '[uúùûü]', n: '[nñ]', c: '[cç]' })[c] ?? c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('').replace(/\s+/g, '\\s+')
  const words = [...by.keys()].sort((a, b) => b.length - a.length).slice(0, 800)
  return { re: new RegExp(`(?<![\\p{L}\\p{N}])(${words.map(loose).join('|')})(?![\\p{L}\\p{N}])`, 'giu'), of: (w) => by.get(fold(w).replace(/\s+/g, ' ')) }
}
/** Lo escribe el usuario o llega de otro equipo suyo: se recorta y se valida igual. */
export function cleanEntry(e: any): Entry {
  const s = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '')
  return {
    id: s(e.id, 60) || crypto.randomUUID(), game: Number(e.game) || 0, kind: e.kind in KINDS ? e.kind : 'nota', name: s(e.name, 120).trim(), aliases: (Array.isArray(e.aliases) ? e.aliases : []).map((a: unknown) => s(a, 120).trim()).filter(Boolean).slice(0, 20),
    text: s(e.text, 60_000), image: s(e.image, 2000) || undefined, char: Number(e.char) || undefined, solved: !!e.solved || undefined, updated: Number(e.updated) || Date.now(),
    refs: (Array.isArray(e.refs) ? e.refs : []).filter((r: any) => Number(r?.msg)).map((r: any) => ({ scene: Number(r.scene) || 0, msg: Number(r.msg), who: s(r.who, 120) || undefined, quote: s(r.quote, 400) || undefined })).slice(0, 200),
  }
}
