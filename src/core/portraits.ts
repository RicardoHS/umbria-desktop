import type { Entry } from './wiki'
import { fold } from './search'

export type Portrait = { author: string; image: string; char?: number }
export type Pixels = Map<string, Uint8ClampedArray>
/** Con estos nombres escribe quien dirige cuando narra, no un personaje. */
export const narrator = (name: string) => /^(?:(?:el |la )?(?:director(?:a|\/a)?|master|narrador(?:a|\/a)?)|dj|gm|pnjs?|npcs?|sistema)$/.test(fold(name.trim()))
/** Vacío si no hay retrato o es uno de los dibujos genéricos de la web. */
export function portraitKey(image?: string) {
  if (!image) return ''
  try {
    const u = new URL(image, 'https://www.comunidadumbria.com')
    if (!/^https?:$/.test(u.protocol) || /(?:sin[_-]?(?:foto|avatar|imagen|retrato)|default|placeholder|anonimo|no[_-]?image|\/static\/(?:user\/static\/|partidas\/|umbria\/)*imgs?\/)/i.test(u.pathname)) return ''
    for (const k of ['w', 'h', 'width', 'height', 'size', 'v', 'ts']) u.searchParams.delete(k)
    return u.hostname + u.pathname + u.search
  } catch { return '' }
}

// Misma ilustración en miniatura o recomprimida. Nunca se compara la identidad de personas.
export function similar(a?: Uint8ClampedArray, b?: Uint8ClampedArray) {
  if (!a?.length || a.length !== b?.length) return false
  let diff = 0, contrast = 0
  for (let i = 0; i < a.length; i++) {
    diff += Math.abs(a[i] - b[i])
    contrast += Math.abs(a[i] - a[i % 4])
  }
  return contrast / a.length > 10 && diff / a.length < 5
}
export function attachPortraits(entries: Entry[], faces: Portrait[], pixels: Pixels = new Map()) {
  const people = entries.filter(e => e.kind === 'pj' || e.kind === 'pnj')
  const ids = new Map(people.filter(e => e.char).map(e => [e.char, e]))
  const owners = new Map<string, Set<Entry>>()
  const put = (e: Entry, image?: string) => {
    const key = portraitKey(image)
    if (!key) return
    if (!owners.has(key)) owners.set(key, new Set())
    owners.get(key)!.add(e)
  }
  for (const e of people) put(e, e.image)
  for (const f of faces) {
    const entry = ids.get(f.char)
    if (entry) { entry.image ||= f.image; put(entry, f.image) }
  }
  const proposed = new Map<string, { name: string; people: Set<Entry> }>()
  for (const { char, author, image } of faces) {
    const key = portraitKey(image)
    if (!author || !key || narrator(author) || /^(director|master|narrador|pnj|jugador|desconocido)\b/i.test(fold(author))) continue
    const set = new Set<Entry>()
    if (char) {
      const byId = ids.get(char)
      if (byId) set.add(byId)
    } else {
      for (const [k, list] of owners) if (key === k || similar(pixels.get(key), pixels.get(k))) for (const e of list) set.add(e)
    }
    const candidate = proposed.get(fold(author)) ?? { name: author, people: new Set<Entry>() }
    for (const e of set) candidate.people.add(e)
    proposed.set(fold(author), candidate)
  }
  const used = new Set(entries.flatMap(e => [e.name, ...e.aliases].map(fold)))
  for (const [key, { name, people }] of proposed) {
    if (people.size !== 1 || used.has(key)) continue
    const e = [...people][0]
    if (e.aliases.length < 20) e.aliases = [...e.aliases, name]
  }
  return entries
}
