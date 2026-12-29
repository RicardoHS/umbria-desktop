import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { AREA_GET, AREAS } from '../src/core/actions'
import type { Req } from '../src/core/types'
import { card, cardAt } from '../src/ui/lib/board'
import { after, position, same, state as music } from '../src/ui/lib/board-music'
import { applyBg, bgKey, bgStyle, dropBg, hasBg, loseFiles, targets, visible } from '../src/ui/lib/sheet-bg'
import { deadline, reach, state } from '../src/ui/lib/sheet-move'
import { DOMParser } from './read-dom'

vi.mock('dompurify', () => ({ default: { addHook() {}, sanitize: (s: string) => s } }))
vi.stubGlobal('window', {})
const { modelPayload } = await import('../src/ui/lib/game')
beforeAll(() => { vi.stubGlobal('DOMParser', DOMParser) })
afterAll(() => { vi.unstubAllGlobals() })
const { account, board, game } = { account: AREAS.account.actions, board: AREAS.board.actions, game: AREAS.game.actions }
const form = (r: Req) => Object.fromEntries(r.form ?? []), ok = (p: string) => AREA_GET.some((r) => r.test(p))

describe('cartas en el tablero', () => {
  it('se leen por turno y se envían redondeadas', () => {
    expect(ok('/mazos/api/tablero/7/cartas?turno=2')).toBe(true)
    expect(ok('/mazos/api/tablero/7/cartas/poner')).toBe(false)
    expect(board.putCard(7, 3, 9, 100.6, 40.2, 2)).toMatchObject({ method: 'POST', path: '/mazos/api/tablero/7/cartas/poner' })
    expect(form(board.putCard(7, 3, 9, 100.6, 40.2, 2))).toEqual({ mazo_id: 3, carta_id: 9, posX: 101, posY: 40, turno: 2 })
    expect(board.moveCard(7, 27, 1, 2).path).toBe('/mazos/api/tablero/7/carta/27/mover')
    expect(board.dropCard(7, 27).path).toBe('/mazos/api/tablero/7/carta/27/quitar')
    for (const f of [() => board.putCard(7, 3, 9, NaN, 0, 1), () => board.dropCard('7/..', 1), () => board.cardWidth(7, Infinity)]) expect(f).toThrow()
  })
  it('se coge la de encima, medida desde su centro', () => {
    const l = [card({ id: 1, posX: '100', posY: '100' }), card({ id: 2, posX: 150, posY: 100 })], hit = (x: number, y: number) => cardAt(l, 100, () => 1.5, x, y)?.id
    expect([hit(60, 100), hit(120, 100), hit(100, 174), hit(100, 176), hit(201, 100)]).toEqual([1, 2, 2, undefined, undefined])
  })
})

describe('música del tablero', () => {
  const s = (x: object) => music({ pausada: false, pista: { id: 4, titulo: 'Lluvia', tipo: 'mp3' }, playlist: null, iniciada_en: 10_000, posicion_ms: 0, modo: 'secuencial', ...x })!
  it('envía solo lo que cada orden necesita', () => {
    expect(ok('/musica/api/tablero/7/estado')).toBe(true); expect(ok('/musica/api/tablero/7/control')).toBe(false)
    expect(board.music(7, 'play', 4)).toEqual({ method: 'POST', path: '/musica/api/tablero/7/control', json: { accion: 'play', pista: 4 } })
    expect(board.music(7, 'pausa', undefined, 1234.6).json).toEqual({ accion: 'pausa', posicion_ms: 1235 })
    expect(board.music(7, 'siguiente', undefined, 50).json).toEqual({ accion: 'siguiente' })
    expect(() => board.music(7, 'borrar')).toThrow()
  })
  it('calcula por dónde va y reconoce un aviso repetido', () => {
    expect(position(s({}), 15_000)).toBe(5000)
    expect(position(s({ pausada: true, posicion_ms: 700 }), 15_000)).toBe(700)
    expect(same(s({}), s({ iniciada_en: 11_000 }), 15_000)).toBe(true)
    expect(same(s({}), s({ iniciada_en: 13_000 }), 15_000)).toBe(false)
    expect(same(s({}), s({ pausada: true, posicion_ms: 5000 }), 15_000)).toBe(false)
    expect(same(null, s({}))).toBe(false)
  })
  it('al terminar repite, sigue o se para', () => {
    expect([after(s({ pista: { id: 4, repetir: true } })), after(s({})), after(s({ modo: null }))]).toEqual(['play', 'siguiente', ''])
    expect(music(null)).toBeNull(); expect(music({ pista: {} })!.pista).toBeNull()
  })
})

describe('fondos de un modelo de ficha', () => {
  const model = () => ({ id: 5, descripcion: ' Ficha ', fondo: '/static/a.jpg', paginas: [{ id: 'n-1', titulo: 'P', grupos: [{ id: 8, titulo: 'G', campos: [] }] }] }) as any
  it('cada sitio tiene su campo y su opacidad', () => {
    const m = model()
    expect(targets(m).map((x) => x.key)).toEqual(['fondo', 'fondo_pagina_n-1', 'fondo_grupo_8'])
    expect(bgKey('grupo', 'a b/c')).toBe('fondo_grupo_a_b_c')
    expect([visible({}), visible({ fondoIntensidad: 20 }), visible({ fondoOpacidad: 10, fondoIntensidad: 20 }), visible({ fondoOpacidad: 900 })]).toEqual([35, 80, 10, 100])
  })
  it('poner y quitar llegan a lo que se guarda', () => {
    const m = model(); applyBg(m, 40, 'fondo')
    expect(modelPayload(m).basics).toMatchObject({ fondoOpacidadPendiente: 40, fondoIntensidad: 60, aplicarFondoIntensidad: true, eliminarFondo: false })
    dropBg(m)
    expect(hasBg(m)).toBe(false)
    expect(modelPayload(m).basics).toMatchObject({ fondo: '', eliminarFondo: true, aplicarFondoIntensidad: false })
  })
  it('un borrador recuperado no promete archivos que ya no están', () => {
    const m = model(); applyBg(m.paginas[0], 40, 'fondo_pagina_n-1')
    expect(loseFiles(m)).toBe(1)
    expect(m.paginas[0]).toMatchObject({ fondoArchivo: null, aplicarFondoIntensidad: false })
  })
  it('la imagen se pinta con un velo del tema, y solo si es segura', () => {
    expect(bgStyle({ fondo: '/static/a.jpg' }).backgroundImage).toContain('url("https://www.comunidadumbria.com/static/a.jpg")')
    expect(bgStyle({ fondo: 'javascript:alert(1)' })).toEqual({}); expect(bgStyle({ fondo: '/a.jpg', eliminarFondo: true })).toEqual({})
  })
  it('los archivos viajan en su campo, y no en otro', () => {
    const save = (field: string) => game.saveModel({ id: 5, eliminarFondo: false, aplicarFondoIntensidad: true }, [], {}, [{ field, name: 'a.png', type: 'image/png' }], new Uint8Array(2))
    expect(save('fondo_grupo_8')).toMatchObject({ files: [{ field: 'fondo_grupo_8', name: 'a.png' }] })
    expect(form(save('fondo'))).toMatchObject({ eliminar_fondo: '0', aplicar_fondo_intensidad: '1' })
    expect(() => save('basicos')).toThrow('Fondo no válido')
  })
})

describe('pasar personajes a otra versión', () => {
  it('rutas y órdenes', () => {
    expect(ok('/api/fichas/modelo/migracion/previo/4/5')).toBe(true); expect(ok('/api/fichas/modelo/migracion/iniciar')).toBe(false)
    expect(form(game.startMove(4, 5))).toEqual({ origen: 4, destino: 5 })
    expect(game.moveCharacter(9, 'probar').path).toBe('/api/fichas/personaje/migracion/9/probar')
    expect(() => game.moveCharacter(9, 'borrar')).toThrow()
  })
  it('lo cuenta en singular y en plural', () => {
    expect(reach({ personajes: 1, partidas: 1, excluidos: 0 })).toBe('Se migrará 1 personaje y 1 partida activa pasará a usar la ficha nueva.')
    expect(reach({ personajes: 3, partidas: 2, excluidos: 2 })).toContain('No se migran 2 personajes')
    expect(state({ estado: 'P', papel: 'antigua', otra: { descripcion: 'B', version: '2' }, limite: '3/2/2027', pendientes: 1 })).toContain('Migrando a «B», versión 2. El plazo termina el 3/2/2027. Falta 1 personaje por migrar.')
    expect(state({ estado: 'M', papel: 'antigua', otra: { descripcion: 'B' }, limite: '3/2/2027', pendientes: 0 })).toContain('No falta ningún personaje por migrar.')
    expect([deadline({ dias: 1 }), deadline({ dias: null }), deadline({ dias: 0 })].map((x) => x.slice(0, 14))).toEqual(['Queda menos de', 'La ficha actua', 'El plazo ha te'])
  })
})

it('unir incidencias pide una principal, o crea una nueva', () => {
  expect(account.ticketMerge(5, 9)).toMatchObject({ method: 'POST', path: '/incidencias/api/5' })
  expect(form(account.ticketMerge(5, 9))).toEqual({ accion: 'unificar', destino: 'existente', principal_id: 9 })
  expect(form(account.ticketMerge(5))).toEqual({ accion: 'unificar', destino: 'nueva' })
  expect(() => account.ticketMerge(5, '9/1' as any)).toThrow()
  expect(ok('/incidencias/api/0?mostrar=T&buscar_unificacion=mapa&pagina=1')).toBe(true)
})
