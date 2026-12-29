import { enrichEntries } from '../../core/wiki-index'
import { linkTo, merged, unlinked } from '../../core/wiki-links'
import { flatten } from '../../core/find'
import { fold } from '../../core/search'
import type { Pixels } from '../../core/portraits'
import { look } from './look'
import { thumbnails } from './portraits'
import { debounce } from './util'
import { reactive, shallowReactive, watch } from 'vue'
import { mergeCharacters, matcher, type Entry, type Matcher } from '../../core/wiki'
import { api, on } from './api'
import { attempt, open, state, tab } from './store'

export interface Book { hidden: string[]; entries: Entry[]; match: Matcher | null }
const books = shallowReactive(new Map<number, Book>()), asked = new Set<number>()
/** Tarjeta que sale al pasar por un nombre reconocido. */
export const card = reactive({ id: '', game: 0, x: 0, y: 0 })

/** Entradas de una partida, más sus personajes, que se conocen sin apuntarlos. Se cargan una vez y se mantienen al día. */
const discoveries = new Map<number, Awaited<ReturnType<typeof api.wikiSuggestions>>>()
const generations = new Map<number, number>()
async function discover(game: number) {
  const generation = (generations.get(game) ?? 0) + 1
  generations.set(game, generation)
  if (!look.scene.autoWiki) discoveries.delete(game)
  if (look.scene.autoWiki) {
    const result = await api.wikiSuggestions(game).catch(() => null)
    if (!result || generations.get(game) !== generation) return
    discoveries.set(game, result)
  }
  await load(game)
}
export async function hideSuggestions(game: number, id?: string) {
  const hidden = id ? [...new Set([...(books.get(game)?.hidden ?? []), id])] : []
  await api.setPref('wikiHidden:' + game, hidden)
  await load(game)
}
export const suggested = (e: Entry) => e.id.startsWith('auto-')
/** Sale sola, de los mensajes o del reparto: no hay nada guardado todavía. */
export const auto = (e: Entry) => e.id.startsWith('pj-') || suggested(e)
// Lo guardado, sin los nombres que se le añaden al vuelo por el retrato.
const stored = async (e: Entry) => (auto(e) ? undefined : (await api.wiki(e.game)).find(x => x.id === e.id)) ?? e
const put = (e: Entry) => api.putEntry(auto(e) ? { ...e, id: undefined } : e)
/** Devuelve la entrada que queda a la vista. */
export async function associate(how: 'same' | 'related', from: Entry, to: Entry): Promise<string> {
  const [a, b] = await Promise.all([stored(from), stored(to)])
  if (how === 'same') {
    const { id } = await put(merged(b, a))
    if (!auto(a)) await api.dropEntry(a.id)
    return id
  }
  // Se guardan las sugerencias: la relación no debe perderse si un nombre deja de proponerse.
  const [x, y] = [suggested(a) ? await put(a) : a, suggested(b) ? await put(b) : b]
  const [owner, other] = auto(x) && !auto(y) ? [y, x] : [x, y]
  const { id } = await put({ ...owner, links: [...(owner.links ?? []), linkTo(other)] })
  return owner === x ? id : x.id
}
/** Suma a una entrada lo que se acaba de apuntar, y su nombre como otro nombre. */
export async function addTo(to: Entry, extra: Entry) { return put(merged(await stored(to), extra)) }

/** Secciones plegadas de la ficha de una entrada. */
export const folds = reactive({ by: false, about: false })
api.pref('wikiFolds').then((v) => { if (v) Object.assign(folds, v) }).catch(() => {})
export const setFold = (k: keyof typeof folds, v: boolean) => { folds[k] = v; attempt(api.setPref('wikiFolds', { ...folds })) }

/** La entrada de quien firma un mensaje. */
export const entryOf = (game: number, char: number | undefined, name: string) => {
  const l = book(game)?.entries ?? [], same = (n: string) => fold(n.trim()) === fold(name.trim())
  return (char && l.find((e) => e.char === char)) || l.find((e) => (e.kind === 'pj' || e.kind === 'pnj') && (!char || !e.char) && [e.name, ...e.aliases].some(same)) || undefined
}
/** Petición de ver una entrada en el panel derecho de una escena. */
export const beside = reactive({ tab: '', id: '', turn: 0 })
export const canBeside = (game: number) => tab.value?.kind === 'scene' && tab.value.game === game
/** Leyendo una escena se abre al lado, sin dejar de leer. Fuera de ella, en una pestaña. */
export function showEntry(game: number, e?: Pick<Entry, 'id' | 'name'>, where: 'auto' | 'tab' = 'auto', background = false) {
  if (where === 'auto' && !background && canBeside(game)) return void Object.assign(beside, { tab: tab.value!.id, id: e?.id ?? '', turn: beside.turn + 1 })
  const title = state.games.find((g) => g.id === game)?.title ?? ''
  open(e ? { kind: 'wiki', game, ref: e.id, q: e.id, title: e.name } : { kind: 'wiki', game, title: `Enciclopedia · ${title}` }, background)
}
export async function dissociate(e: Entry, other: Entry, entries: Entry[]) {
  for (const [a, b] of [[e, other], [other, e]]) {
    const own = await stored(a), links = unlinked(own, b, entries)
    if (links.length !== (own.links?.length ?? 0)) await put({ ...own, links })
  }
}
watch(() => look.scene.autoWiki, () => { for (const game of asked) discover(game) })
watch(() => look.scene.portraits, () => { for (const game of asked) load(game) })
const expanded = new Set<number>(), loading = new Map<number, number>()
export function book(game: number, full = false): Book | undefined {
  if (!game) return
  const refresh = () => load(game)
  const first = !asked.has(game), more = full && !expanded.has(game)
  if (first) {
    asked.add(game)
    const update = debounce(() => { if (look.scene.autoWiki) discover(game) }, 1400)
    on('chronology:' + game, update)
    on('scenes:' + game, update)
    on('indexReset', () => { update.cancel(); discover(game) })
    if (look.scene.autoWiki) discover(game)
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
  const cast = (source: string) => api.cached(`/partidas/api/${source}/${game}`, 3_600_000).then(r => r.data, () => null)
  const [own, main, extra, hidden] = await Promise.all([api.wiki(game).catch(() => []), cast('get-pjs-cinta'),
    expanded.has(game) ? cast('get-pjs') : [], api.pref('wikiHidden:' + game).catch(() => null)])
  const dismissed: string[] = Array.isArray(hidden) ? hidden : []
  if (loading.get(game) !== seq) return
  // Sin el reparto no se distingue un PNJ del personaje de un jugador.
  const found = discoveries.get(game), data = found && !main ? { ...found, terms: found.terms.filter(t => !t.char) } : found
  const compare = look.scene.autoWiki && look.scene.portraits
  const stale = () => loading.get(game) !== seq
  const publish = (pixels?: Pixels) => {
    let entries = mergeCharacters(game, own, [extra, main], compare)
    if (data && look.scene.autoWiki) entries = enrichEntries(entries, data, dismissed, compare, pixels)
    books.set(game, { entries, hidden: dismissed, match: matcher(entries.filter(e => !e.mentions || /^\p{Lu}/u.test(e.name))) })
    return entries
  }
  const entries = publish()
  if (data && expanded.has(game) && look.scene.portraits && look.scene.autoWiki) {
    const pixels = await thumbnails(entries, data.faces, stale)
    if (!stale() && pixels.size) publish(pixels)
  }
}

/** Señala los nombres conocidos dentro de un texto ya limpio. La primera vez que sale cada nombre en el mensaje, para no llenarlo de marcas. Un sinónimo cuenta aparte. */
export function mark(html: string, b: Book): string {
  if (!b.match) return html
  const box = document.createElement('template')
  box.innerHTML = html
  const walk = document.createTreeWalker(box.content, NodeFilter.SHOW_TEXT), nodes: Text[] = [], seen = new Set<string>()
  while (walk.nextNode()) { const n = walk.currentNode as Text; if (n.data.length > 2 && !n.parentElement?.closest('a, button, summary, code, pre')) nodes.push(n) }
  for (const n of nodes) {
    let at = 0; const out = document.createDocumentFragment()
    for (const m of n.data.matchAll(b.match.re)) {
      const id = b.match.of(m[0]), name = flatten(m[0])
      if (!id || seen.has(name)) continue
      seen.add(name)
      out.append(n.data.slice(at, m.index), Object.assign(document.createElement('span'), { className: 'wk', textContent: m[0] }))
      ;(out.lastChild as HTMLElement).dataset.wk = id
      at = m.index + m[0].length
    }
    if (at) { out.append(n.data.slice(at)); n.replaceWith(out) }
  }
  return seen.size ? box.innerHTML : html
}
