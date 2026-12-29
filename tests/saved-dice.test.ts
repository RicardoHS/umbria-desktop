import { expect, it } from 'vitest'
import { formula, parse, PRESETS } from '../src/ui/lib/play-dice'
import { dropRoll, putRoll, rollsFor, type SavedRoll } from '../src/ui/lib/saved-dice'

const row = (name: string, game = 0, formula = '1d20+5'): SavedRoll => ({ name, formula, motivo: '', hidden: false, game })

it('guardar añade al final, y con el mismo nombre sustituye sin moverla', () => {
  const l = putRoll(putRoll([], row('Ataque')), row('Sigilo'))
  expect(l.map((x) => x.name)).toEqual(['Ataque', 'Sigilo'])
  expect(putRoll(l, row('ATAQUE', 0, '2d6'))).toEqual([row('ATAQUE', 0, '2d6'), row('Sigilo')])
})
it('el mismo nombre puede existir en dos partidas y cada una ve la suya', () => {
  const l = [row('Ataque', 1), row('Ataque', 2, '5d10'), row('Moneda')]
  expect(putRoll(l, row('Ataque', 2, '6d10'))[0]).toEqual(l[0])
  expect(rollsFor(l, 2)).toEqual([l[1], l[2]])
  expect(dropRoll(l, l[1])).toEqual([l[0], l[2]])
})
it('cambiar el nombre conserva el sitio y no deja dos iguales', () => {
  const l = [row('A'), row('B'), row('C')]
  expect(putRoll(l, row('Z'), l[1]).map((x) => x.name)).toEqual(['A', 'Z', 'C'])
  expect(putRoll(l, row('C'), l[0]).map((x) => x.name)).toEqual(['C', 'B'])
  expect(putRoll(l, row('B', 7), l[1])).toEqual([l[0], row('B', 7), l[2]])
})
it('una tirada guardada vuelve al constructor igual que estaba', () => {
  for (const f of [...PRESETS.map((x) => x[1]), '2d6+1d8-2[>=15]', '1d20+3,1d6']) expect(formula(parse(f))).toBe(f)
})
