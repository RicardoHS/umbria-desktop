import { describe, expect, it } from 'vitest'
import { AREA_GET, AREAS } from '../src/core/actions'
import { Backend } from '../src/core/backend'
import type { Req, Res } from '../src/core/types'
import { crowds } from '../src/ui/lib/play-annex'
import { recount, REACTIONS } from '../src/ui/lib/reactions'
import { memorySql } from './helpers'

const act = (name: string, ...a: any[]) => { const [area, k] = name.split('.'); return AREAS[area].actions[k](...a) as any }
const may = (path: string) => AREA_GET.some((r) => r.test(path))

describe('tiradas del tablero que pasan a un mensaje', () => {
  it('manda por separado las que se añaden y las que se dejan', () => {
    const r = act('board.takeRolls', 7, 55, [1, 2], [3])
    expect(r.path).toBe('/tableros3/tiradas-trasladar')
    expect(r.form).toEqual([['escena_id', 7], ['mensaje_id', 55], ['aceptar', 1], ['aceptar', 2], ['rechazar', 3]])
  })
  it('para descartarlas no hace falta mensaje', () => {
    expect(act('board.takeRolls', 7, 0, [], [3]).form).toEqual([['escena_id', 7], ['rechazar', 3]])
  })
})

describe('listas para fichas en los anexos', () => {
  it('se crean en la raíz o dentro de una carpeta', () => {
    expect(act('play.addGroup', 9, 0, 'ficha', 4, 'Tienda')).toMatchObject({ path: '/info/ppal/9', form: [['accion', 'agregar_grupo_ficha'], ['grupo_id', 4], ['titulo', 'Tienda']] })
    expect(act('play.addGroup', 9, 3, 'personajes', 4)).toMatchObject({ path: '/info/carpeta/3', form: [['accion', 'agregar_grupo_personajes'], ['grupo_id', 4]] })
    expect(() => act('play.addGroup', 9, 3, 'otro', 4)).toThrow()
  })
  it('se rellenan, se copian a fichas y se vacían', () => {
    expect(act('play.listSave', 3, 0, { nombre: 'Espada' }).form).toEqual([['accion', 'grupo_ficha_guardar'], ['item_id', 0], ['variables', '{"nombre":"Espada"}']])
    expect(act('play.listMove', 3, 'copiar', [1, 2], [8]).form).toEqual([['accion', 'grupo_ficha_trasladar'], ['modo', 'copiar'], ['item_ids', '1,2'], ['destino_ids', '8']])
    expect(() => act('play.listMove', 3, 'borrar', [1], [8])).toThrow()
    expect(act('play.listRemove', 3, [1]).form).toEqual([['accion', 'grupo_ficha_borrar_varios'], ['item_ids', '1']])
  })
})

it('las lecturas nuevas se permiten, y las que cambian algo no', () => {
  for (const x of ['/info/carpeta/3?accion=grupo_ficha', '/info/carpeta/3?accion=grupo_ficha_nuevo', '/info/carpeta/3?accion=grupo_ficha_destinos', '/info/ppal/9?accion=grupos_ficha', '/info/carpeta/3?accion=grupos_personajes', '/info/carpeta/3?vista=personajes', '/tableros3/tiradas-pendientes?escena_id=7&rechazadas=1', '/foro/api/mensajes/5/reacciones', '/partidas/api/escenas-silenciadas']) expect(may(x), x).toBe(true)
  for (const x of ['/info/carpeta/3?accion=grupo_ficha_borrar', '/partidas/api/escenas-silenciadas/7/silenciar', '/tableros3/tiradas-trasladar', '/foro/api/mensajes/5/reaccion']) expect(may(x), x).toBe(false)
})

it('una escena se oculta y se recupera', () => {
  expect(act('read.hideScene', 7, true)).toMatchObject({ method: 'POST', path: '/partidas/api/escenas-silenciadas/7/silenciar' })
  expect(act('read.hideScene', 7, false).path).toBe('/partidas/api/escenas-silenciadas/7/mostrar')
})

describe('reacciones del foro', () => {
  it('solo cuenta una por persona y mensaje', () => {
    expect(recount({ me_gusta: 2, dado: 1 }, 'me_gusta', 'dado')).toEqual({ me_gusta: 1, dado: 2 })
    expect(recount({ dado: 1 }, 'dado', '')).toEqual({ dado: 0 })
    expect(recount({}, '', 'genial')).toEqual({ genial: 1 })
  })
  it('manda lo mismo que la web y avisa si no se acepta', async () => {
    const log: Req[] = []; let ok = true
    const b = new Backend(memorySql(), async (r): Promise<Res> => { log.push(r); return { status: 200, headers: {}, body: JSON.stringify({ success: ok, message: 'Tema cerrado' }) } }, () => {})
    await b.forumReact(4, 5, REACTIONS[0].k)
    expect(log[0]).toMatchObject({ method: 'POST', path: '/foro/api/mensajes/5/reaccion' })
    expect(Object.fromEntries(log[0].form!)).toEqual({ action: 'reaccion_mensaje', mensaje_id: 5, tema_id: 4, tipo: 'me_gusta', estado: 'me_gusta' })
    ok = false
    await expect(b.forumReact(4, 5, '')).rejects.toThrow('Tema cerrado')
  })
})

it('las carpetas con personajes cuentan también los de dentro', () => {
  const pj = { tipo: 'P' }, tree = [{ id: 1, titulo: 'Ayudas', items: [{ tipo: 'T' }], carpetas: [] }, { id: 2, titulo: 'Encuentros', items: [pj], carpetas: [{ id: 3, titulo: 'Cripta', items: [pj, pj, { tipo: 'I' }] }] }]
  expect(crowds(tree)).toEqual([{ id: 2, name: 'Encuentros', count: 3 }, { id: 3, name: 'Encuentros › Cripta', count: 2 }])
})
