import { expect, it } from 'vitest'
import { AREA_GET } from '../src/core/actions'
import { board as area } from '../src/core/actions/board'
import type { Req } from '../src/core/types'
import { alpha, board, brushPath, cellAt, cellCenter, distance, fig, figAt, figures, fit, fogRects, keep, lifeInput, mark, markAt, said, seen, snap, snapMark, strokeHit, thin, uncovered, zoomAt, type Stroke } from '../src/ui/lib/board'

const a = area.actions, form = (r: Req) => Object.fromEntries(r.form ?? []), ok = (p: string) => AREA_GET.some((r) => r.test(p))
const g = { grid_ancho: 50, grid_alto: 40, grid_left: 10, grid_top: 5 }
const F = (d: object) => fig({ id: 1, posX: 10, posY: 5, tam: 1, permiso: true, ...d })

it('solo se leen rutas que no modifican nada', () => {
  for (const p of ['/tableros3/get-tablero/7', '/tableros3/get-trazos/7/2', '/tableros3/fondos?partida_id=3', '/tableros3/tiradas/7?desde=9', '/tableros3/tiradas/7/grupo?clave=t1&antes=4', '/combates/get-combatientes/5?biblioteca=false&turno=1']) expect(ok(p), p).toBe(true)
  for (const p of ['/tableros3/borrar-tablero/7', '/tableros3/get-tablero/7/../borrar', '/tableros3/tiradas/7?desde=9&x=1', '/combates/del-turno/5']) expect(ok(p), p).toBe(false)
})
it('cada acción envía los campos de la web', () => {
  expect(form(a.move(5, 2, 10.4, 20.6, 2))).toEqual({ accion_id: 5, turno_numero: 2, x: 10, y: 21, tam: 2 })
  expect(form(a.rotate(5, -3))).toEqual({ accion_id: 5, direccion: -3 })
  expect(form(a.show(9, 5, 'transparente', 70))).toEqual({ estado: 'transparente', accion_id: 5, transparencia: 70 })
  expect(form(a.show(9, 5, 'visible', 70))).toEqual({ estado: 'visible', accion_id: 5 })
  expect(form(a.state(5, 3, 'Aturdido', 2, 1))).toMatchObject({ estado_origen_id: 3, descripcion: '' })
  expect(form(a.state(5, 0, 'Aturdido', 2, 1))).toMatchObject({ estado_origen_id: 0, descripcion: 'Aturdido' })
  expect(JSON.parse(form(a.add(9, 2, 7, null, [{ id: 'grupo', library: false, count: 1, min: 0, max: 0 }])).datos as string)).toEqual({ turno_numero: 2, tablero_id: 7, combatientes: [{ personajeId: 'grupo', biblioteca: false, cantidad: 1, vida_min: 0, vida_max: 0 }] })
  expect(JSON.parse(form(a.add(9, 2, 7, { x: 100, y: 50 }, [])).datos as string)).toMatchObject({ pos_x: 100, pos_y: 50 })
  expect(form(a.roll(7, 3, 'Ataque: a\nfondo', '1d20+3')).tiradas).toBe('Ataque  a fondo:1d20+3')
  expect(form(a.roll(7, 3, ' ', '1d20')).tiradas).toBe('Tirada:1d20')
  const b = { id: 0, titulo: 'x', escena_id: 0, visible: true, grid_ancho: 50, grid_alto: 50, grid_left: 0, grid_top: 0, grid_color: '#fff', grid_mostrar: true, grid_snap: false, tipo_fondo: 'F' }
  expect(a.save(3, b, 'm.png', 'image/png', new Uint8Array(1))).toMatchObject({ path: '/tableros3/nuevo-tablero', file: { field: 'imagen_fichero', name: 'm.png' } })
  expect(a.save(3, { ...b, id: 8, tipo_fondo: 'B', fondo_biblioteca_id: 4 }).path).toBe('/tableros3/set-tablero')
})
it('los datos no válidos no llegan a enviarse', () => {
  for (const f of [() => a.move('1/2', 1, 0, 0, 1), () => a.move(1, 1, NaN, 0, 1), () => a.show(1, 1, 'nada'), () => a.addTurn('5/../x'), () => a.stroke(1, 1, { tipo: 'otro', geometria: [] }), () => a.paint(1, 1, 0, { mode: 'borrar', shape: 'circulo', w: 1, h: 1, points: [] })]) expect(f).toThrow()
})
it('normaliza lo que el servidor manda como texto', () => {
  expect(mark({ id: 1, posX: '20', posY: '3', ancho: '2', alto: '1', tam: '1', giro: '10', opacidad: '0.5', visible: 'false' })).toMatchObject({ posX: 20, ancho: 2, giro: 10, opacidad: 0.5, visible: false })
  expect(board({ grid_ancho: 0, ancho_px: null })).toMatchObject({ grid_ancho: 1, ancho_px: 200, marcadores: [], estados: [] })
  expect(figures({ numero: 1, iniciativas: [{ id: 1, descripcion: '', numero: 0, acciones: [{ id: 4, posX: '7', tam: null }] as any }] })[0]).toMatchObject({ id: 4, posX: 7, tam: 1, visibilidad: 'visible', estados: [] })
  expect(figures(null)).toEqual([])
})
it('un jugador no ve las figuras ocultas; quien las lleva y dirección, sí', () => {
  const h = F({ visibilidad: 'invisible', permiso: false })
  expect(seen(h, false)).toBe(false); expect(seen(h, true)).toBe(true); expect(seen({ ...h, permiso: true }, false)).toBe(true)
  expect(alpha(F({ visibilidad: 'transparente', transparencia: 70 }))).toBeCloseTo(0.3)
})
it('ajusta a la cuadrícula respetando sus márgenes', () => {
  expect(snap(g, 80, 30)).toEqual({ x: 60, y: 45 })
  expect(snap(g, 10, 5)).toEqual({ x: 10, y: 5 })
  expect(snapMark(g, mark({ ancho: 2, alto: 1, tam: 1 }), 65, 30)).toEqual({ x: 60, y: 25 })
  expect(cellAt(g, 10, 5)).toEqual({ x: 1, y: 1 }); expect(cellAt(g, 9, 4)).toEqual({ x: 0, y: 0 })
  expect(cellAt(g, ...(Object.values(cellCenter(g, { x: 3, y: 4 })) as [number, number]))).toEqual({ x: 3, y: 4 })
  expect(distance({ x: 1, y: 1 }, { x: 4, y: 3 })).toBe(5)
})
it('al ampliar no se mueve el punto señalado, y no se pierde el tablero', () => {
  const c = { x: 30, y: -20, z: 1 }, n = zoomAt(c, 1.7, 200, 100)
  expect((200 - n.x) / n.z).toBeCloseTo(170); expect((100 - n.y) / n.z).toBeCloseTo(120)
  expect(zoomAt(c, 100, 0, 0).z).toBe(4); expect(zoomAt(c, 0.001, 0, 0).z).toBe(0.1)
  const b = { ancho_px: 1000, alto_px: 500 }, f = fit(b, 848, 600)
  expect(f.z).toBeCloseTo(0.8); expect(f.x).toBeCloseTo(24)
  expect(keep({ x: -9999, y: 9999, z: 1 }, b, 800, 600)).toEqual({ x: -920, y: 520, z: 1 })
})
it('encuentra la figura y el marcador bajo el puntero, también girados', () => {
  expect(figAt(g, [F({ id: 1 }), F({ id: 2 })], 20, 20)?.id).toBe(2)
  expect(figAt(g, [F({})], 100, 20)).toBeUndefined()
  const m = mark({ id: 3, posX: 200, posY: 200, ancho: 4, alto: 1, tam: 1, giro: 0 })
  expect(markAt(g, [m], 290, 200)?.id).toBe(3); expect(markAt(g, [{ ...m, giro: 90 }], 290, 200)).toBeUndefined(); expect(markAt(g, [{ ...m, giro: 90 }], 200, 290)?.id).toBe(3)
})
it('las filas de niebla se juntan en rectángulos', () => {
  const f = { activa: true, revision: 1, geometria: { w: 100, h: 100, components: [{ rows: [[0, [0, 10]], [1, [0, 10]], [2, [0, 10, 20, 30]], [4, [0, 10]]] as [number, number[]][] }] } }
  const r = fogRects(f)
  expect(r).toEqual([[0, 0, 10, 3], [20, 2, 10, 1], [0, 4, 10, 1]])
  expect(uncovered(r, 5, 2)).toBe(true); expect(uncovered(r, 5, 3)).toBe(false); expect(uncovered(r, 10, 0)).toBe(false); expect(fogRects(null)).toEqual([])
})
it('una pincelada rápida no deja huecos', () => {
  const pts = brushPath(g, { mode: 'descubrir', shape: 'cuadrado', w: 1, h: 1, snap: false, points: [[0, 0], [300, 0]] })
  for (let i = 1; i < pts.length; i++) expect(pts[i][0] - pts[i - 1][0]).toBeLessThan(50)
  expect(pts.at(-1)).toEqual([300, 0])
})
it('los trazos pierden los puntos sobrantes y se pueden señalar', () => {
  expect(thin([0, 0, 5, 0, 10, 0, 10, 10])).toEqual([0, 0, 10, 0, 10, 10]); expect(thin([1, 2])).toEqual([1, 2])
  const s = (d: Partial<Stroke>): Stroke => ({ id: 1, tipo: 'linea', color: '#000', grosor: 2, relleno: false, geometria: [0, 0, 100, 0], ...d })
  expect(strokeHit(s({}), 50, 5)).toBe(true); expect(strokeHit(s({}), 50, 20)).toBe(false)
  expect(strokeHit(s({ tipo: 'circulo', geometria: [50, 50, 90, 50] }), 50, 50)).toBe(false); expect(strokeHit(s({ tipo: 'circulo', geometria: [50, 50, 90, 50], relleno: true }), 50, 50)).toBe(true)
})
it('un «mensaje» del servidor es un rechazo, salvo que haya ido bien', () => {
  expect(() => said({ mensaje: 'El director ha bloqueado el dibujo' }, 'trazo')).toThrow('bloqueado')
  expect(() => said({ mensaje: 'No' })).toThrow('No'); expect(() => said(null, 'trazo')).toThrow()
  expect(said({ mensaje: '' })).toEqual({ mensaje: '' }); expect(said({ mensaje: 'Ok', anadidos: 0 }, 'anadidos').anadidos).toBe(0); expect(said({ bloqueado: false }, 'bloqueado').bloqueado).toBe(false)
})
it('la vida se fija, se suma o se resta', () => {
  expect(lifeInput('+3', 5)).toBe(8); expect(lifeInput('-7', 5)).toBe(-2); expect(lifeInput(' 12 ', 5)).toBe(12)
  for (const t of ['', 'x', '1.5', '--2']) expect(lifeInput(t, 5)).toBeNull()
})
