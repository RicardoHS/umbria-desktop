import { portraitKey, type Portrait } from './portraits'
import { fold } from './search'
import type { Entry, WikiKind } from './wiki'

export interface Passage { id: number; scene: number; author: string; text: string; role?: string; char?: number; image?: string }
type Term = { name: string; kind: WikiKind; count: number; scenes: Set<number>; proper: boolean; named: boolean; last: number }
const skip = new Set(('ahora aqui aunque asi bien buena buenas bueno buenos casi claro como con cuando cuanto donde desde despues entonces era entre eso esa ese esta estan estaba esto este estos ella ellos ellas gracias hace hasta habia hacia hay hola incluso luego mientras mira mucho nada nadie nosotros nuestro otra otro para pero porque puede pues quien quiero cuando siempre sobre solo tambien tampoco tanto tenia tiene todos toda todo todos tras una unos usted vamos vale vosotros vuestro ya cada algo pronto luego sin embargo cuando parece menos mejor ademas antes mas fuera mismo otro otra realmente tirada tiradas dados mensaje nota juego notas director turno escena partida off topic master jugadores acciones mirada momento cabeza ojos hacia tiempo mano manos cosas lugar parte mundo final nuevo nuevo hombre mujer noche paso lado puerta verdad estaba podia solo decir dijo pensar saber hacer tener seria donde ahora quizas ver parecia alguien lleva pasado rostro forma claro bastante primero largo').split(' '))
const category: Partial<Record<string, WikiKind>> = {}
for (const [kind, words] of [
  ['lugar', 'ciudad bosque castillo puente palacio torre puerto plaza mercado posada taberna monte valle montaña rio lago reino calle cueva camino templo catedral ruinas isla villa pueblo mina fortaleza aldea cripta santuario bahia mazmorra distrito ciudadela'],
  ['grupo', 'orden gremio clan cofradia ejercito hermandad guardia consejo compania alianza sociedad culto banda casa familia'],
  ['objeto', 'anillo espada grimorio medallon corona daga libro amuleto cristal escudo sello llave pergamino gema reliquia pocion artefacto talisman collar'],
  ['pista', 'profecia secreto enigma acertijo misterio maldicion leyenda profecia ritual conspiracion carta mapa runa simbolo pista'],
  ['pnj', 'capitan capitana doctor doctora duque duquesa rey reina conde condesa lord lady general maestre don dona senador senor senora profesor profesora comandante baron baronesa'],
] as const) for (const word of words.split(' ')) category[word] = kind
const kindOf = (word: string) => Object.hasOwn(category, word) ? category[word] : undefined
const capitals = /(?<![\p{L}\d])\p{Lu}[\p{L}’'-]{1,39}(?:\s+(?:(?:de la|de los|de las|del|de|la|los|las|el|y)\s+)?\p{Lu}[\p{L}’'-]{1,39}){0,3}(?![\p{L}\d])/gu
const nouns = /(?:^|[^\p{L}])(?:el|la|un|una|del|al|los|las|su|esta|este)\s+(\p{Ll}{4,28})(?!\p{L})/giu

/** El índice vive solo en memoria. Cada mensaje cuenta una vez por candidato. */
export class WikiIndex {
  private terms = new Map<string, Term>()
  readonly faces = new Map<string, Portrait>()
  private actors = new Map<string, Passage>()
  private authors = new Set<string>()
  add(row: Passage) {
    const author = fold(row.author.trim())
    if (author) this.authors.add(author)
    const key = portraitKey(row.image)
    if (author && key && row.image) this.faces.set([row.char, author, key].join('|'), { author: row.author, image: row.image, char: row.char })
    if (author && /^(pnj|npc|personaje no jugador)$/i.test(row.role ?? '')) this.actors.set(row.char ? 'pj-' + row.char : author, row)
    const add = (name: string, proper: boolean, named = false) => {
      const key = fold(name), word = key.split(' ')[0]
      if (key.length < 4 || skip.has(word) || key.length > 90) return
      const kind = kindOf(word) ?? 'termino'
      if (kind === 'pnj' && !named) return
      const t = this.terms.get(key) ?? { name, kind, count: 0, scenes: new Set<number>(), proper, named, last: -1 }
      if (proper && !t.proper) t.name = name
      t.proper ||= proper
      t.named ||= named
      if (t.last !== row.id) { t.count++; t.last = row.id; t.scenes.add(row.scene) }
      this.terms.set(key, t)
    }
    const text = row.text.replace(/https?:\/\/\S+/gi, ' ').replace(/\s+/g, ' ')
    for (const m of text.matchAll(capitals)) {
      let name = m[0].replace(/^(?:El|La|Los|Las|Una?|Unos|Unas|En|Al|De|Desde|Con|Por|Pero|Hacia|Hasta|Para|Tras) /, '')
      const before = text.slice(Math.max(0, m.index - 28), m.index)
      const prefix = /(\p{Ll}+)\s+(?:(?:del|de la|de los|de las|de)\s+)?$/u.exec(before)
      if (prefix && kindOf(fold(prefix[1]))) name = prefix[0][0].toUpperCase() + prefix[0].slice(1) + name
      const named = name.includes(' ')
      if (!named && (!before || /[.!?…]\s*$/.test(before))) continue
      add(name, true, named)
    }
    for (const m of text.matchAll(nouns)) {
      if (/^\p{Ll}/u.test(m[1])) add(m[1], false)
    }
  }
  entries(game: number): Entry[] {
    const result: Entry[] = []
    const make = (key: string, name: string, kind: WikiKind): Entry => ({
      game, id: 'auto-' + key, name, kind, aliases: [], text: '', updated: 0, refs: [],
    })
    for (const [key, a] of this.actors) result.push({ ...make(key, a.author, 'pnj'), char: a.char, image: a.image })
    const score = (t: Term) => t.count + 3 * t.scenes.size + (t.named ? 6 : 0) + (t.kind === 'termino' ? 0 : 3)
    const sorted = [...this.terms].filter(([key, t]) => !this.authors.has(key) &&
      t.count >= (t.named || t.proper || t.kind !== 'termino' ? 2 : 4))
      .sort(([, a], [, b]) => score(b) - score(a) || a.name.localeCompare(b.name, 'es'))
    const covered = new Set<string>()
    for (const [key, t] of sorted) if (t.named) for (const part of key.split(' ')) covered.add(part)
    let common = 0
    for (const [key, t] of sorted) {
      if (covered.has(key) || (!t.proper && t.kind === 'termino' && ++common > 15)) continue
      result.push({ ...make(key, t.name, t.kind), mentions: t.count })
      if (result.length >= this.actors.size + 80) break
    }
    return result
  }
}

/** Siempre tienen prioridad las anotaciones, los alias y el reparto oficial. */
export function withSuggestions(entries: Entry[], suggestions: Entry[], hidden: string[]) {
  const names = new Set(entries.flatMap(e => [e.name, ...e.aliases].map(fold)))
  const chars = new Set(entries.map(e => e.char).filter(Boolean))
  const dismissed = new Set(hidden)
  return entries.concat(suggestions.filter(e =>
    !dismissed.has(e.id) && (e.char ? !chars.has(e.char) : !names.has(fold(e.name)))))
}
