import { portraitKey } from './portraits'
import { flag } from './scene-status'

export const KINDS = { pj: 'Protagonistas', pnj: 'PNJ', lugar: 'Lugares', pista: 'Pistas', objeto: 'Objetos', grupo: 'Grupos', termino: 'Términos', nota: 'Notas' } as const
export type WikiKind = keyof typeof KINDS
/** Dónde se menciona: un mensaje concreto, con la frase que se apuntó. */
export interface Ref { scene: number; msg: number; who?: string; quote?: string }
/** Relación con otra entrada de la misma partida. */
export interface Link { id?: string; char?: number; name: string }
export interface Entry { links?: Link[]; mentions?: number; id: string; game: number; kind: WikiKind; name: string; aliases: string[]; text: string; image?: string; char?: number; refs: Ref[]; solved?: boolean; updated: number }

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
/** Nadie escribe siempre el nombre completo: vale la primera palabra si es distintiva. */
const short = (n: string) => { const w = n.split(/\s+/); return w.length > 1 && w[0].length > 3 && !/^(el|la|los|las|don|doña|sir|capit[aá]n|señora?|doctora?|hermana?|padre|madre|maestr[oa]|rey|reina|lord|lady|conde(sa)?|bar[oó]n(esa)?)$/i.test(w[0]) ? [w[0]] : [] }

export function characterKind(c: any): 'pj' | 'pnj' {
  const npc = flag(c.es_pnj) ?? flag(c.pnj)
  if (npc !== undefined) return npc ? 'pnj' : 'pj'
  const type = String(c.tipo ?? '').toLowerCase()
  if (type === 'pj' || type === 'pnj') return type
  return c.jugadores?.length || flag(c.asignado_usuario) ? 'pj' : 'pnj'
}

/** Une el reparto visible con las fichas anotadas sin sustituir sus nombres, imágenes o notas. */
export function characterEntries(game: number, own: Entry[], ...sources: any[]): Entry[] {
  return mergeCharacters(game, own, sources, true)
}
export function mergeCharacters(game: number, own: Entry[], sources: any[], portraits: boolean): Entry[] {
  const roster = new Map<number, any>()
  for (const source of sources) {
    const rows = Array.isArray(source) ? source : [source?.personajes, source?.pjs].filter(Array.isArray).flat()
    const npcs = Array.isArray(source?.pnjs) ? source.pnjs.map((c: any) => ({ ...c, es_pnj: true })) : []
    for (const c of [...rows, ...npcs]) {
      const id = Number(c?.id_personaje ?? c?.id)
      if (!Number.isSafeInteger(id) || id <= 0 || !c?.nombre?.trim?.()) continue
      const prev = roster.get(id)
      roster.set(id, { ...prev, ...c, id, imagen: c.imagen || c.url_imagen || prev?.imagen })
    }
  }
  const entries = own.map(e => ({ ...e }))
  const names = new Map<string, number>(), images = new Map<string, number>()
  for (const c of roster.values()) {
    const n = fold(c.nombre.trim()), k = portraits ? portraitKey(c.imagen) : ''
    names.set(n, (names.get(n) ?? 0) + 1)
    if (k) images.set(k, (images.get(k) ?? 0) + 1)
  }
  const duplicates = (name: string) => (names.get(fold(name)) ?? 0) > 1
  for (const c of roster.values()) {
    const name = c.nombre.trim()
    const image = portraits ? portraitKey(c.imagen) : ''
    const free = entries.filter(e => !e.char && (e.kind === 'pj' || e.kind === 'pnj'))
    const matching = image && images.get(image) === 1
      ? free.filter(e => portraitKey(e.image) === image) : []
    const byName = free.filter(e => [e.name, ...e.aliases].some(n => fold(n) === fold(name)) &&
      (!image || !portraitKey(e.image) || image === portraitKey(e.image)))
    const found = entries.find(e => e.char === c.id) ?? (matching.length === 1 ? matching[0] :
      !duplicates(name) && byName.length === 1 ? byName[0] : undefined)
    if (found) {
      if (!duplicates(name) && ![found.name, ...found.aliases].some(n => fold(n) === fold(name))) found.aliases = [...found.aliases, name]
      found.char = c.id
      found.image ||= c.imagen
    } else {
      entries.push({ id: 'pj-' + c.id, game, kind: characterKind(c), name, aliases: short(name), text: '',
        image: c.imagen, char: c.id, refs: [], updated: 0 })
    }
  }
  return entries
}

export interface Matcher { re: RegExp; of(word: string): string | undefined }
/** Reconoce en un texto los nombres de la enciclopedia, sin distinguir tildes ni mayúsculas y por palabras enteras. Gana el nombre más largo.
 * Lo apuntado y los nombres del reparto mandan sobre lo que solo se propone (sugerencias y nombres abreviados). Entre iguales, un nombre repetido no señala a nadie. */
export function matcher(entries: Pick<Entry, 'id' | 'name' | 'aliases'>[]): Matcher | null {
  const by = new Map<string, string>(), rank = new Map<string, number>(), ambiguous = new Set<string>()
  for (const e of entries) for (const n of [e.name, ...e.aliases]) {
    const k = fold(n.trim()).replace(/\s+/g, ' '), r = e.id.startsWith('auto-') || (e.id.startsWith('pj-') && n !== e.name) ? 1 : 2, was = rank.get(k) ?? 0
    if (k.length < 3 || r < was) continue
    if (r > was) { by.set(k, e.id); rank.set(k, r); ambiguous.delete(k) }
    else if (by.get(k) !== e.id) ambiguous.add(k)
  }
  for (const k of ambiguous) by.delete(k)
  if (!by.size) return null
  // Cada letra acepta su versión con tilde: el texto se compara tal cual está escrito.
  const loose = (s: string) => [...s].map((c) => ({ a: '[aáàâä]', e: '[eéèêë]', i: '[iíìîï]', o: '[oóòôö]', u: '[uúùûü]', n: '[nñ]', c: '[cç]' })[c] ?? c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('').replace(/\s+/g, '\\s+')
  const words = [...by.keys()].sort((a, b) => b.length - a.length).slice(0, 800)
  return { re: new RegExp(`(?<![\\p{L}\\p{N}])(${words.map(loose).join('|')})(?![\\p{L}\\p{N}])`, 'giu'), of: (w) => by.get(fold(w).replace(/\s+/g, ' ')) }
}
const limits = { aliases: 20, text: 60_000, refs: 200, links: 100 }

/** Una fusión borra la entrada de origen tras guardar el destino. Hay que rechazar
 * el cambio antes de guardar si se perdería parte de lo que se quiere conservar. */
export function checkEntrySize(e: Partial<Entry>) {
  const check = (key: keyof typeof limits, unit: string) => {
    if ((e[key]?.length ?? 0) > limits[key]) {
      throw new Error(`La entrada superaría el límite de ${limits[key]} ${unit}. No se ha guardado el cambio.`)
    }
  }
  check('aliases', 'nombres alternativos')
  check('text', 'caracteres de notas')
  check('refs', 'mensajes enlazados')
  check('links', 'relaciones')
}

/** Valida y acota también los datos que llegan de otro equipo. */
export function cleanEntry(e: any): Entry {
  const s = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '')
  return {
    id: s(e.id, 60) || crypto.randomUUID(), game: Number(e.game) || 0, kind: e.kind in KINDS ? e.kind : 'nota', name: s(e.name, 120).trim(), aliases: (Array.isArray(e.aliases) ? e.aliases : []).map((a: unknown) => s(a, 120).trim()).filter(Boolean).slice(0, limits.aliases),
    text: s(e.text, limits.text), image: s(e.image, 2000) || undefined, char: Number(e.char) || undefined, solved: !!e.solved || undefined, updated: Number(e.updated) || Date.now(),
    refs: (Array.isArray(e.refs) ? e.refs : []).filter((r: any) => Number(r?.msg)).map((r: any) => ({ scene: Number(r.scene) || 0, msg: Number(r.msg), who: s(r.who, 120) || undefined, quote: s(r.quote, 400) || undefined })).slice(0, limits.refs),
    links: (Array.isArray(e.links) ? e.links : []).map((l: any) => ({ id: s(l?.id, 60) || undefined, char: Number(l?.char) || undefined, name: s(l?.name, 120).trim() })).filter((l: Link) => l.name).slice(0, limits.links),
  }
}
