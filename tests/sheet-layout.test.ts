import { expect, it, vi } from 'vitest'

vi.stubGlobal('window', {})
const { narrowSpans } = await import('../src/ui/lib/game')

const of = (...n: (number | string | undefined)[]) => n.map((columnas) => ({ columnas }))
it('reparte los campos de una ficha en un panel estrecho sin partir las filas que caben', () => {
  // Habilidad con su valor difícil y extremo: la fila se queda como en la web.
  expect(narrowSpans(of(8, 2, 2, 8, 2, 2))).toEqual([8, 2, 2, 8, 2, 2])
  // Seis por fila pasan a tres, y cuatro a dos.
  expect(narrowSpans(of(2, 2, 2, 2, 2, 2, 3, 3, 3, 3))).toEqual([4, 4, 4, 4, 4, 4, 6, 6, 6, 6])
  expect(narrowSpans(of(12, 6, 6, 4))).toEqual([12, 6, 6, 4])
  expect(narrowSpans(of(3, 2, 3), true)).toEqual([4, 4, 4])
  expect(narrowSpans(of('6', undefined, 0, 40))).toEqual([6, 6, 6, 12])
  expect(narrowSpans([])).toEqual([])
})
