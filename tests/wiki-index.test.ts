import { describe, expect, it } from 'vitest'
import { Backend } from '../src/core/backend'
import { attachPortraits, portraitKey, similar } from '../src/core/portraits'
import { characterEntries, cleanEntry, matcher, mergeCharacters } from '../src/core/wiki'
import { enrichEntries, withSuggestions, WikiIndex } from '../src/core/wiki-index'
import { FakeUmbria, memorySql } from './helpers'

describe('enciclopedia automática', () => {
  it('puntúa por mensajes distintos, agrupa lugares y distingue términos comunes de las muletillas', () => {
    const index = new WikiIndex()
    for (let id = 1; id <= 4; id++) index.add({ id, scene: id % 2, author: 'Tania',
      text: 'Ahora Tania lleva el astrolabio al Castillo de Bruma. El capitán Mauro vigila la entrada. La mano y el tiempo.' })
    index.add({ id: 5, scene: 1, author: 'Iván', text: 'Vi a Roldán. Vi a Roldán. Vi a Roldán.' })
    const terms = index.entries(1)
    expect(terms).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: 'Castillo de Bruma', kind: 'lugar', mentions: 4 }),
      expect.objectContaining({ name: 'Capitán Mauro', kind: 'pnj' }),
      expect.objectContaining({ name: 'astrolabio', kind: 'termino' }),
    ]))
    expect(terms.some(t => t.mentions && ['Tania', 'Roldán', 'Ahora', 'mano', 'tiempo', 'Bruma'].includes(t.name))).toBe(false)
    const note = cleanEntry({ game: 1, kind: 'lugar', aliases: ['Castillo de Bruma'], name: 'Casa' })
    const list = withSuggestions([note], terms, ['auto-astrolabio'])
    expect(list.filter(x => x.name === 'Castillo de Bruma' || x.name === 'astrolabio')).toEqual([])
    expect(list[0]).toBe(note)
  })
  it('separa la preposición y el artículo de los nombres compuestos', () => {
    const index = new WikiIndex()
    for (const id of [1, 2]) index.add({ id, scene: 2, author: 'Ella', text: 'En el Castillo del Eco quedaban los Hombres de la Niebla.' })
    expect(index.entries(1)).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: 'Castillo del Eco', kind: 'lugar' }),
      expect.objectContaining({ name: 'Hombres de la Niebla', kind: 'grupo' }),
    ]))
  })
  it('solo lee lo descargado para esta partida y elimina propuestas al borrar los mensajes', async () => {
    const web = new FakeUmbria(), b = new Backend(memorySql(), web.transport, () => {})
    b.db.putPage(8, 1, 1, { escena: { title: 'R' }, partida: { id: 1 }, pages: 1, messages: 1 },
      [{ id: 102, fecha: 5, emisor: { nombre: 'Agente', rol: 'Aventurera', url: '/a.jpg', id_personaje: 6 }, texto: 'Hola' } as any])
    expect((await b.wikiSuggestions(2)).terms).toEqual([])
    const first = await b.wikiSuggestions(1)
    expect(first.terms[0]).toMatchObject({ name: 'Agente', kind: 'pnj', image: '/a.jpg', char: 6 })
    expect(withSuggestions(characterEntries(1, [], [{ id: 6, nombre: 'Agente', tipo: 'pj' }]), first.terms, [])).toHaveLength(1)
    b.db.dropScene(8)
    expect((await b.wikiSuggestions(1)).terms).toEqual([])
    expect(web.log).toHaveLength(0)
  })
  it('no fusiona homónimos, retratos compartidos ni identificadores distintos', () => {
    const note = cleanEntry({ game: 1, kind: 'pnj', name: 'Alex', image: '/a.png?w=32' })
    const cast = characterEntries(1, [note], [{ id: 8, nombre: 'Alex', imagen: '/b.png' }, { id: 9, nombre: 'Alex', imagen: '/a.png' }])
    expect(cast.map(c => c.char)).toEqual([9, 8])
    expect(note.char).toBeUndefined()
    const others = [[{ id: 8, nombre: 'Dora', imagen: '/a.png' }]]
    expect(mergeCharacters(1, [note], others, false)).toHaveLength(2)
    expect(mergeCharacters(1, [note], others, true)).toHaveLength(1)
    expect(matcher(cast)?.of('Alex')).toBeUndefined()
    attachPortraits(cast, [{ author: 'Lince', image: '/a.png?h=64' }, { author: 'Otro', image: '/a.png', char: 88 }])
    expect(cast[0].aliases).toEqual(['Lince'])
    expect(cast[1].aliases).toEqual([])
    cast[1].image = '/a.png'
    attachPortraits(cast, [{ author: 'Desconocida', image: '/a.png' }])
    expect(cast.flatMap(e => e.aliases)).toEqual(['Lince'])
    expect(portraitKey('/static/img/sin_imagen.png')).toBe('')
  })
  it('comprueba el retrato antes de crear otro PNJ si el mensaje lleva un alias sin ID', () => {
    const index = new WikiIndex()
    index.add({ id: 1, scene: 1, text: '', author: 'Lince', image: '/d.png?w=64' })
    const data = { terms: index.entries(1), faces: [...index.faces.values()] }
    const dora = { id: 7, nombre: 'Dora', imagen: '/d.png' }
    const cast = characterEntries(1, [], [dora])
    const entries = enrichEntries(cast, data, [], true)
    expect(entries).toHaveLength(1)
    expect(entries[0]).toMatchObject({ name: 'Dora', aliases: ['Lince'] })
    expect(enrichEntries(characterEntries(1, [], [dora]), data, [], false)).toHaveLength(2)
    const shared = characterEntries(1, [], [dora, { ...dora, id: 8, nombre: 'Juan' }])
    expect(enrichEntries(shared, data, [], true)).toHaveLength(3)
    expect(shared.flatMap(c => c.aliases)).toEqual([])
  })
  it('reconoce los PNJ por el nombre y el retrato con que escribe quien dirige', () => {
    const index = new WikiIndex(), generic = '/static/partidas/imgs/director.png'
    const post = (id: number, author: string, image: string, char?: number) => index.add({ id, scene: 1, text: 'Hola.', author, image, char })
    post(1, 'Director/a', generic); post(2, 'Narradora', '/n.png')
    post(3, 'Ernesto', '/static/user/imagenes/e.png'); post(4, 'ernesto', generic)
    post(5, 'Goblin tutor', '/static/user/imagenes/g.png', 31)
    post(6, 'Aldara', '/static/user/static/umbria/imgs/goblin_novato.png', 7); post(7, 'Tabernero', '', 8)
    const data = { terms: index.entries(1), faces: [...index.faces.values()] }
    const cast = characterEntries(1, [], [{ id: 7, nombre: 'Aldara', jugadores: [{}] }, { id: 8, nombre: 'Tabernero', jugadores: [] }])
    const list = enrichEntries(cast, data, [], true)
    expect(list.map(e => [e.name.toLowerCase(), e.kind, e.image])).toEqual([
      ['aldara', 'pj', undefined], ['tabernero', 'pnj', undefined],
      ['goblin tutor', 'pnj', '/static/user/imagenes/g.png'], ['ernesto', 'pnj', '/static/user/imagenes/e.png'],
    ])
    expect(enrichEntries(cast, data, ['auto-ernesto'], true).some(e => e.name.toLowerCase() === 'ernesto')).toBe(false)
  })
  it('el dibujo por defecto de la web no une a dos personajes', () => {
    for (const image of ['/static/partidas/imgs/director.png', '/static/user/static/umbria/imgs/goblin_novato.png']) expect(portraitKey(image)).toBe('')
    expect(portraitKey('/static/user/imagenes/partidas/pjs/1.png')).not.toBe('')
  })
  it('acepta la misma ilustración recomprimida, jamás un retrato plano', () => {
    const pixels = Uint8ClampedArray.from([12, 22, 32, 255, 202, 240, 212, 255])
    const thumb = pixels.map(v => v + 2)
    expect(similar(pixels, thumb)).toBe(true)
    expect(similar(thumb, thumb.map(v => 255 - v))).toBe(false)
    expect(similar(new Uint8ClampedArray(16), new Uint8ClampedArray(16))).toBe(false)
    const cast = characterEntries(1, [], [{ id: 7, nombre: 'Dora', imagen: '/d.png' }])
    attachPortraits(cast, [{ author: 'Rayo', image: '/e.png' }], new Map([[portraitKey('/d.png'), pixels], [portraitKey('/e.png'), thumb]]))
    expect(cast[0].aliases).toContain('Rayo')
  })
})
