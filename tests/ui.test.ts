import { expect, it, vi } from 'vitest'
import type { Scene } from '../src/core/types'
vi.stubGlobal('window', {})
const { arrange } = await import('../src/ui/lib/timeline')
const { fuzzy, when } = await import('../src/ui/lib/util')

const s = (id: number, pos: number, meta: Scene['meta'] = {}, x: Partial<Scene> = {}): Scene => ({ id, game: 1, title: `E${id}`, kind: 'J', pos, desc: '', meta, canEdit: false, count: 0, ...x })
const ids = (l: Scene[], o: any) => arrange(l, o).map((c): [string, number[]] => [c.name, c.scenes.map((x) => x.id)])

it('el orden del director es el de la web, agrupado por capítulo', () => {
  expect(ids([s(1, 0, { chapter: 'A' }), s(2, 1, { chapter: 'A' }), s(3, 2, { chapter: 'B' })], 'manual')).toEqual([['A', [1, 2]], ['B', [3]]])
})
it('la historia respeta el orden cronológico que puso el director', () => {
  const l = ids([s(1, 0, { at: 20 }), s(2, 1, { at: 10 }), s(3, 2, { at: 15 })], 'story').flatMap((c) => c[1])
  expect(l).toEqual([2, 3, 1])
})
it('reciente pone arriba lo último escrito', () => {
  expect(ids([s(1, 0, {}, { last: 5 }), s(2, 1, {}, { last: 9 })], 'activity').flatMap((c) => c[1])).toEqual([2, 1])
})
it('la paleta ignora acentos y premia el inicio de palabra', () => {
  expect(fuzzy('capitulo', 'Capítulo 1')).toBeGreaterThan(0)
  expect(fuzzy('zzz', 'Capítulo 1')).toBe(0)
  expect(fuzzy('tab', 'La taberna')).toBeGreaterThan(fuzzy('tab', 'Establo'))
})
it('las fechas vacías o rotas no se muestran', () => { expect(when(null)).toBe(''); expect(when('xx')).toBe('') })
it('una escena sin capítulo no parece del grupo anterior', () => {
  expect(ids([s(1, 0, {}, { kind: 'R' }), s(2, 1), s(3, 2, {}, { kind: 'R' })], 'manual')).toEqual([['Reglamento', [1]], ['Juego', [2]], ['Reglamento', [3]]])
})
