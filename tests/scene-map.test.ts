import { expect, it, vi } from 'vitest'
import type { Msg, PageData } from '../src/core/types'
import { locate, outlines, sceneMap } from '../src/ui/lib/scene-map'

function page(n: number, total = 193, size = 20) {
  const messages = Array.from({ length: Math.min(size, total - (n - 1) * size) }, (_, index) => ({
    id: 1000 + (n - 1) * size + index, emisor: { nombre: 'Alba' }, texto: 'Un mensaje',
  } as Msg))
  return { page: n, pages: Math.ceil(total / size), total, messages } as PageData
}

it('salta desde la última página parcial sin cargar el resto de la escena', () => {
  const m = sceneMap([page(10)])
  expect(m.size).toBe(20)
  expect(m.target(0)).toMatchObject({ page: 1, index: 0, fraction: 0 })
  expect(m.target(.47)).toMatchObject({ page: 5, index: 10 })
  expect(m.target(1)).toMatchObject({ page: 10, index: 12, id: 1192, fraction: 1 })
  expect(m.steps).toHaveLength(13)
  expect(m.position(m.target(.47))).toBeCloseTo(.47)
})

it('identifica los mensajes por página incluso en una escena de una sola página', () => {
  const m = sceneMap([page(1, 4)])
  expect(m.target(.5)).toEqual({ page: 1, index: 2, id: 1002, fraction: 0 })
  expect(m.position({ id: 1000, page: 1, index: 2, fraction: .5 })).toBe(.125)
  expect(sceneMap([]).steps).toEqual([])
})

it('ubica el tramo visible en mensajes de alturas distintas y respeta los huecos', () => {
  const m = sceneMap([page(1, 3)])
  const bounds = (id: number) => [{ top: -90, bottom: 60 }, { top: 60, bottom: 160 }, { top: 190, bottom: 510 }][id - 1000]
  expect(locate(m.steps, 0, bounds)).toEqual({ page: 1, id: 1000, index: 0, fraction: .6 })
  expect(locate(m.steps, 160, bounds)).toMatchObject({ id: 1002, fraction: 0 })
  expect(locate(m.steps, 700, bounds)?.fraction).toBe(1)
  expect(locate(m.steps, 50, () => undefined)).toBeUndefined()
})

it('limita el trabajo de dibujo y medición en escenas largas', () => {
  const m = sceneMap(Array.from({ length: 250 }, (_, i) => page(i + 1, 5000)))
  const read = vi.fn((id: number) => ({ top: id * 10, bottom: id * 10 + 10 }))
  expect(locate(m.steps, 33333, read)?.id).toBe(3333)
  expect(read.mock.calls.length).toBeLessThan(16)
  const paths = outlines(m, 400, false)
  expect(paths).toHaveLength(1)
  expect(paths[0].d.split('M').length).toBeLessThanOrEqual(201)
})
