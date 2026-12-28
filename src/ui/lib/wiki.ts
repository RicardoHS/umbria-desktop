import { reactive, shallowReactive } from 'vue'
import { characterEntries, matcher, type Entry, type Matcher } from '../../core/wiki'
import { api, on } from './api'

export interface Book { entries: Entry[]; match: Matcher | null }
const books = shallowReactive(new Map<number, Book>()), asked = new Set<number>()
/** Tarjeta que sale al pasar por un nombre reconocido. */
export const card = reactive({ id: '', game: 0, x: 0, y: 0 })

/** Entradas de una partida, más sus personajes, que se conocen sin apuntarlos. Se cargan una vez y se mantienen al día. */
const expanded = new Set<number>(), loading = new Map<number, number>()
export function book(game: number, full = false): Book | undefined {
  if (!game) return
  const refresh = () => load(game)
  const first = !asked.has(game), more = full && !expanded.has(game)
  if (first) {
    asked.add(game)
    on(`wiki:${game}`, refresh)
    on(`kv:/partidas/api/get-pjs-cinta/${game}`, refresh)
  }
  if (more) {
    expanded.add(game)
    on(`kv:/partidas/api/get-pjs/${game}`, refresh)
  }
  if (first || more) refresh()
  return books.get(game)
}
async function load(game: number) {
  const seq = (loading.get(game) ?? 0) + 1
  loading.set(game, seq)
  const cast = (source: string) => api.cached(`/partidas/api/${source}/${game}`, 3_600_000).then(r => r.data, () => [])
  const [own, main, extra] = await Promise.all([api.wiki(game).catch(() => []), cast('get-pjs-cinta'), expanded.has(game) ? cast('get-pjs') : []])
  if (loading.get(game) !== seq) return
  const entries = characterEntries(game, own, extra, main)
  books.set(game, { entries, match: matcher(entries) })
}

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
