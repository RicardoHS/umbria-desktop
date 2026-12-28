/**
 * Metadatos compartidos de la app, guardados en el servidor dentro del texto de
 * la escena como comentario HTML. La web no los muestra, pero los reciben todos
 * los que pueden ver la escena: nunca guardar aquí nada secreto del director.
 */
export interface SceneMeta {
  /** Capítulo o acto con el que se agrupa la escena. */
  chapter?: string
  /** Fecha dentro de la ficción, texto libre ("3 de marzo de 1625, noche"). */
  date?: string
  /** Posición numérica en la cronología de la ficción. */
  at?: number
  /** Color de la escena en la línea temporal. */
  color?: string
  tags?: string[]
  /** Resumen público escrito por el director. */
  summary?: string
}

const MARK = /<!--\s*umbria-desktop:v1:([A-Za-z0-9+/=_-]+)\s*-->/g

const toB64 = (s: string) => {
  let bin = ''
  for (const b of new TextEncoder().encode(s)) bin += String.fromCharCode(b)
  return btoa(bin)
}
const fromB64 = (s: string) =>
  new TextDecoder().decode(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)))

const str = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.slice(0, max) : undefined)

/** Los metadatos los escribe otro usuario: se valida campo a campo. */
function clean(raw: any): SceneMeta {
  const m: SceneMeta = {}
  if (!raw || typeof raw !== 'object') return m
  m.chapter = str(raw.chapter, 120)
  m.date = str(raw.date, 120)
  if (Number.isFinite(raw.at)) m.at = Number(raw.at)
  if (typeof raw.color === 'string' && /^#[0-9a-f]{6}$/i.test(raw.color)) m.color = raw.color
  if (Array.isArray(raw.tags)) m.tags = raw.tags.map((t: unknown) => str(t, 40)).filter(Boolean).slice(0, 12)
  m.summary = str(raw.summary, 4000)
  for (const k of Object.keys(m) as (keyof SceneMeta)[]) if (m[k] === undefined) delete m[k]
  return m
}

export function readMeta(html: string): SceneMeta {
  const last = [...html.matchAll(MARK)].at(-1)
  if (!last) return {}
  try {
    return clean(JSON.parse(fromB64(last[1])))
  } catch {
    return {}
  }
}

export const stripMeta = (html: string) => html.replace(MARK, '')

export function writeMeta(html: string, meta: SceneMeta): string {
  const m = clean(meta)
  const body = stripMeta(html)
  return Object.keys(m).length ? `${body}<!--umbria-desktop:v1:${toB64(JSON.stringify(m))}-->` : body
}
