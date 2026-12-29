import { fold } from './search'
import type { Entry, Link } from './wiki'

const same = (a: string, b: string) => fold(a.trim()) === fold(b.trim())
const MAX = 20

/** Las sugerencias cambian de identificador al guardarse. Por eso el enlace lleva también el personaje y el nombre. */
export const linkTo = (e: Entry): Link => ({ ...(/^(auto|pj)-/.test(e.id) ? {} : { id: e.id }), ...(e.char ? { char: e.char } : {}), name: e.name })
export const resolve = (l: Link, entries: Entry[]) =>
  (l.id && entries.find(e => e.id === l.id)) || (l.char && entries.find(e => e.char === l.char)) ||
  entries.find(e => [e.name, ...e.aliases].some(n => same(n, l.name))) || undefined

/** Una relación se guarda en una sola entrada y se ve desde las dos. */
export function related(e: Entry, entries: Entry[]): Entry[] {
  const out = new Map<string, Entry>()
  for (const l of e.links ?? []) { const x = resolve(l, entries); if (x) out.set(x.id, x) }
  for (const x of entries) if (x.links?.some(l => resolve(l, entries)?.id === e.id)) out.set(x.id, x)
  out.delete(e.id)
  return [...out.values()]
}
export const unlinked = (e: Entry, other: Entry, entries: Entry[]) => (e.links ?? []).filter(l => resolve(l, entries)?.id !== other.id)

/** Un personaje del reparto existe en la web: puede recibir otros nombres, pero no pasar a ser el nombre de otro. */
export const canBeAlias = (e: Entry) => !e.char || e.id.startsWith('auto-')

/** `from` pasa a ser otro nombre de `to`, que conserva lo suyo y suma lo apuntado en la otra. */
export function merged(to: Entry, from: Entry): Entry {
  const aliases = [...to.aliases]
  for (const n of [from.name, ...from.aliases]) if (![to.name, ...aliases].some(a => same(a, n))) aliases.push(n)
  if (aliases.length > MAX) throw new Error(`«${to.name}» ya tiene ${MAX} nombres. Quita alguno al editarla.`)
  const links = [...(to.links ?? []), ...(from.links ?? [])].filter((l, i, all) =>
    !resolve(l, [to, from]) && all.findIndex(x => x.id === l.id && x.char === l.char && same(x.name, l.name)) === i)
  return {
    ...to, aliases, links, text: [to.text, from.text].filter(Boolean).join('\n\n'), image: to.image || from.image, char: to.char || from.char,
    refs: [...to.refs, ...from.refs.filter(r => !to.refs.some(o => o.msg === r.msg))],
  }
}

/** Sin buscar nada, primero lo que comparte una palabra con el nombre y luego los personajes. */
export function likely(from: Entry, entries: Entry[]): Entry[] {
  const words = (e: Entry) => [e.name, ...e.aliases].flatMap(n => fold(n).split(/[^\p{L}\p{N}]+/u)).filter(w => w.length > 3)
  const mine = new Set(words(from)), score = (e: Entry) => (words(e).some(w => mine.has(w)) ? 4 : 0) + (/^pn?j$/.test(e.kind) ? 2 : 0) + (e.id.startsWith('auto-') ? 0 : 1)
  return entries.filter(e => e.id !== from.id).map(e => ({ e, n: score(e) }))
    .sort((a, b) => b.n - a.n || (b.e.mentions ?? 0) - (a.e.mentions ?? 0) || a.e.name.localeCompare(b.e.name, 'es')).map(x => x.e)
}
