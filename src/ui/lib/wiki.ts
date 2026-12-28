import { reactive, shallowReactive } from 'vue'
import { matcher, type Entry, type Matcher } from '../../core/wiki'
import { api, on } from './api'

export interface Book { entries: Entry[]; match: Matcher | null }
const books = shallowReactive(new Map<number, Book>()), asked = new Set<number>()
/** Tarjeta que sale al pasar por un nombre reconocido. */
export const card = reactive({ id: '', game: 0, x: 0, y: 0 })

/** Entradas de una partida, más sus personajes, que se conocen sin apuntarlos. Se cargan una vez y se mantienen al día. */
export function book(game: number): Book | undefined {
  if (game && !asked.has(game)) { asked.add(game); load(game); on(`wiki:${game}`, () => load(game)); on(`kv:/partidas/api/get-pjs-cinta/${game}`, () => load(game)) }
  return books.get(game)
}
async function load(game: number) {
  const [own, pjs] = await Promise.all([api.wiki(game).catch(() => []), api.cached(`/partidas/api/get-pjs-cinta/${game}`, 3_600_000).then((r) => r.data ?? [], () => [])])
  const auto: Entry[] = pjs.filter((c: any) => !own.some((e) => e.char === c.id || e.name.toLowerCase() === c.nombre.toLowerCase()))
    .map((c: any) => ({ id: `pj-${c.id}`, game, kind: c.jugadores?.length ? 'pj' : 'pnj', name: c.nombre, aliases: short(c.nombre), text: '', image: c.imagen, char: c.id, refs: [], updated: 0 }))
  const entries = [...own.map((e) => (e.char ? { ...e, image: e.image ?? pjs.find((c: any) => c.id === e.char)?.imagen } : e)), ...auto]
  books.set(game, { entries, match: matcher(entries) })
}
/** Nadie escribe siempre el nombre completo: vale la primera palabra si es distintiva. */
const short = (n: string) => { const w = n.split(/\s+/); return w.length > 1 && w[0].length > 3 && !/^(el|la|los|las|don|doña|sir|capit[aá]n|señora?|doctora?|hermana?|padre|madre|maestr[oa]|rey|reina|lord|lady|conde(sa)?|bar[oó]n(esa)?)$/i.test(w[0]) ? [w[0]] : [] }

/** Señala los nombres conocidos dentro de un texto ya limpio. Una vez por entrada y mensaje, para no llenarlo de marcas. */
export function mark(html: string, b: Book): string {
  if (!b.match) return html
  const box = document.createElement('template')
  box.innerHTML = html
  const walk = document.createTreeWalker(box.content, NodeFilter.SHOW_TEXT), nodes: Text[] = [], seen = new Set<string>()
  while (walk.nextNode()) { const n = walk.currentNode as Text; if (n.data.length > 2 && !n.parentElement?.closest('a, button, summary, code, pre')) nodes.push(n) }
  for (const n of nodes) {
    let at = 0; const out = document.createDocumentFragment()
    for (const m of n.data.matchAll(b.match.re)) {
      const id = b.match.of(m[0])
      if (!id || seen.has(id)) continue
      seen.add(id)
      out.append(n.data.slice(at, m.index), Object.assign(document.createElement('span'), { className: 'wk', textContent: m[0] }))
      ;(out.lastChild as HTMLElement).dataset.wk = id
      at = m.index + m[0].length
    }
    if (at) { out.append(n.data.slice(at)); n.replaceWith(out) }
  }
  return seen.size ? box.innerHTML : html
}
