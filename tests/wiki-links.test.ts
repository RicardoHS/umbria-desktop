import { expect, it } from 'vitest'
import { Backend } from '../src/core/backend'
import { characterEntries, cleanEntry, type Entry } from '../src/core/wiki'
import { withSuggestions } from '../src/core/wiki-index'
import { canBeAlias, likely, linkTo, merged, related, unlinked } from '../src/core/wiki-links'
import { FakeUmbria, memorySql } from './helpers'

const entry = (id: string, name: string, x: Partial<Entry> = {}): Entry => ({ ...cleanEntry({ id, name, game: 1, kind: 'termino', updated: 1 }), ...x })

it('una sugerencia pasa a ser otro nombre de un personaje y deja de proponerse', () => {
  const hint = entry('auto-voss', 'Voss', { mentions: 4 }), [mauro] = characterEntries(1, [], [{ id: 5, nombre: 'Capitán Mauro' }])
  const b = new Backend(memorySql(), new FakeUmbria().transport, () => {})
  b.putEntry({ ...merged(mauro, hint), id: undefined })
  const cast = characterEntries(1, b.wiki(1), [{ id: 5, nombre: 'Capitán Mauro' }])
  expect(cast).toHaveLength(1)
  expect(cast[0]).toMatchObject({ name: 'Capitán Mauro', char: 5, aliases: ['Voss'] })
  expect(withSuggestions(cast, [hint], [])).toHaveLength(1)
})
it('al unir dos entradas no se pierde lo apuntado en ninguna', () => {
  const to = entry('a', 'Faro', { text: 'Uno', refs: [{ scene: 1, msg: 1 }], links: [{ id: 'b', name: 'Torre' }, { id: 'c', name: 'Puerto' }] })
  const from = entry('b', 'Torre', { text: 'Dos', aliases: ['FARO', 'Luz'], image: '/t.png', refs: [{ scene: 1, msg: 1 }, { scene: 1, msg: 2 }], links: [{ id: 'c', name: 'Puerto' }] })
  const m = merged(to, from)
  expect(m).toMatchObject({ id: 'a', name: 'Faro', aliases: ['Torre', 'Luz'], text: 'Uno\n\nDos', image: '/t.png', links: [{ id: 'c', name: 'Puerto' }] })
  expect(m.refs.map(r => r.msg)).toEqual([1, 2])
  // Quien apuntaba a la que desaparece la encuentra por su nombre.
  expect(related(entry('d', 'Isla', { links: [{ id: 'b', name: 'Torre' }] }), [m]).map(e => e.id)).toEqual(['a'])
  expect(() => merged(entry('x', 'X', { aliases: Array.from({ length: 20 }, (_, i) => 'n' + i) }), from)).toThrow('20 nombres')
})
it('la relación se ve desde las dos, sobrevive al guardar la otra y se quita', () => {
  const [ela] = characterEntries(1, [], [{ id: 7, nombre: 'Ela' }]), ring = cleanEntry({ ...entry('r', 'Anillo'), links: [linkTo(ela)] })
  expect(ring.links).toEqual([{ id: undefined, char: 7, name: 'Ela' }])
  expect(related(ring, [ring, ela])).toEqual([ela])
  expect(related(ela, [ring, ela])).toEqual([ring])
  const saved = { ...ela, id: 'nuevo', name: 'Ela Vance' }
  expect(related(ring, [ring, saved])).toEqual([saved])
  expect(unlinked(ring, saved, [ring, saved])).toEqual([])
  expect(cleanEntry({ name: 'n', links: [{ name: ' ' }, null, { name: 'a', id: 3 }] }).links).toEqual([{ id: undefined, char: undefined, name: 'a' }])
})
it('un personaje del reparto no puede ser el alias de otro, y se propone antes lo parecido', () => {
  const [ela] = characterEntries(1, [], [{ id: 7, nombre: 'Ela' }])
  expect(canBeAlias(ela)).toBe(false)
  expect(canBeAlias(entry('auto-pj-9', 'Goblin', { char: 9 }))).toBe(true)
  const hint = entry('auto-mauro', 'Mauro')
  expect(likely(hint, [ela, hint, entry('auto-luz', 'Luz', { mentions: 9 }), entry('auto-c', 'Capitán Mauro')]).map(e => e.name)).toEqual(['Capitán Mauro', 'Ela', 'Luz'])
})
