import { attachPortraits, narrator, portraitKey, type Pixels, type Portrait } from './portraits'
import { fold } from './search'
import type { Entry, WikiKind } from './wiki'

export interface Passage { id: number; scene: number; author: string; text: string; char?: number; image?: string }
type Term = { name: string; kind: WikiKind; count: number; scenes: Set<number>; proper: boolean; named: boolean; last: number }
const skip = new Set(`
 acciones ademas ahora algo alguien antes apenas aquel aquella aqui asi asunto aun aunque bastante bien buena
 buenas bueno buenos cabeza cada casi cercania cierto claro como con cosas cuando cuanto cuerpo dados decir
 desde despues dia dijo director donde ella ellas ellos embargo entonces entre era esa escena ese eso esta estaba
 estan este esto estos final forma fuera gracias gran habia hace hacer hacia hasta hay hola hombre incluso intenso
 juego jugadores lado larga largo lleva luego lugar manana mano manos mas master mejor menos mensaje mientras
 mira mirada mismo momento momentos motivo mucho mujer mundo nada nadie noche nosotros nota notas nuestro nuevo
 off ojos otra otro para parece parecia parte partida pasado paso pensar pero poco podia porque primer primera
 primeras primero primeros pronto propio puede puerta pues quien quiero quizas realmente resto rostro saber
 segunda segundo seria siempre siguiente sin sobre solo tambien tampoco tanto tarde tener tenia tercer tercera
 tiempo tiene tipo tirada tiradas toda todo todos topic tras turno ultima ultimo una unica unos usted vale vamos
 varios ver verdad vista vosotros voz vuestro ya
`.trim().split(/\s+/))
const category: Partial<Record<string, WikiKind>> = {}
for (const [kind, words] of [
  ['lugar', 'ciudad bosque castillo puente palacio torre puerto plaza mercado posada taberna monte valle montana rio lago reino calle cueva camino templo catedral ruinas isla villa pueblo mina fortaleza aldea cripta santuario bahia mazmorra distrito ciudadela'],
  ['grupo', 'orden gremio clan cofradia secta alianza organizacion legion escuadron hombres hermanas hermanos ejercito hermandad guardia consejo compania sociedad culto banda casa familia'],
  ['objeto', 'anillo espada grimorio medallon corona daga libro amuleto cristal escudo sello llave pergamino gema reliquia pocion artefacto talisman collar'],
  ['pista', 'profecia secreto enigma acertijo misterio maldicion leyenda ritual conspiracion carta mapa runa simbolo pista'],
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
    // El rol del mensaje es un subtítulo libre. Quien dirige escribe con el nombre y el retrato que quiera, sin identificador,
    // o con un personaje suyo. Los que figuran en el reparto se descartan después, en `withSuggestions`.
    if (author && !narrator(row.author)) {
      const id = row.char ? 'pj-' + row.char : author
      this.actors.set(id, { ...row, image: key ? row.image : this.actors.get(id)?.image })
    }
    const add = (name: string, proper: boolean, named = false) => {
      const key = fold(name), word = key.split(' ')[0]
      if (key.length < 4 || skip.has(word) || key.length > 90) return
      const kind = kindOf(word) ?? 'termino'
      if (!named && /^(hombres|hermanas|hermanos|camino)$/.test(word)) return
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
      let name = m[0].replace(/^(?:(?:En|Al|De|Desde|Con|Por|Pero|Hacia|Hasta|Para|Tras) )?(?:(?:[Ee]l|[Ll]a|[Ll]os|[Ll]as|[Uu]na?|[Uu]nos|[Uu]nas) )?/, '')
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
    !dismissed.has(e.id) && !chars.has(e.char) && !names.has(fold(e.name))))
}

/** Un PNJ sin identificador puede ser un alias. Si se añadiera antes de comparar,
 * su propia miniatura volvería ambigua hasta una coincidencia única con el reparto. */
export function enrichEntries(entries: Entry[], data: { terms: Entry[]; faces: Portrait[] },
  hidden: string[], compare: boolean, pixels?: Pixels) {
  const identified = data.terms.filter(t => t.char).map(t => ({ ...t }))
  const people = withSuggestions(entries, identified, hidden)
  if (compare) attachPortraits(people, data.faces, pixels)
  return withSuggestions(people, data.terms.filter(t => !t.char), hidden)
}
