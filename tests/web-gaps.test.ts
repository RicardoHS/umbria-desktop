import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { AREA_GET, AREAS } from '../src/core/actions'
import { musicError } from '../src/core/music'
import { requestReset } from '../src/core/recover'
import type { Req, Res } from '../src/core/types'
import { annexFile } from '../src/ui/lib/play-annex'
import { extend, marks, pagePath, quick, type Group } from '../src/ui/lib/server-search'
import { DOMParser } from './read-dom'

vi.mock('electron', () => ({ app: {}, BrowserWindow: class {}, dialog: {}, net: {}, session: {} }))
const { downloadUrl, safeName } = await import('../src/main/files')
const { patience } = await import('../src/main/transport')
beforeAll(() => { vi.stubGlobal('DOMParser', DOMParser) })
afterAll(() => { vi.unstubAllGlobals() })
const { account, play } = { account: AREAS.account.actions, play: AREAS.play.actions }

describe('recuperar la contraseña', () => {
  const net = (post: Partial<Res>) => { const log: Req[] = []; return { log, send: async (r: Req): Promise<Res> => { log.push(r); return r.method === 'POST' ? { status: 200, body: '', headers: {}, ...post } : { status: 200, body: '<form>', headers: {} } } } }
  it('pide antes el formulario y devuelve lo que dice la web', async () => {
    const w = net({ body: '<p class="x" role="status">Si hay una cuenta, te hemos <b>enviado</b> un mensaje.</p>' })
    expect(await requestReset(w, '  aldara ')).toBe('Si hay una cuenta, te hemos enviado un mensaje.')
    expect(w.log.map((r) => [r.method ?? 'GET', r.path])).toEqual([['GET', '/cuenta/recuperar-clave'], ['POST', '/cuenta/recuperar-clave']])
    expect(w.log[1].form).toEqual([['email', 'aldara']])
  })
  it('no da por enviado lo que la web no confirma, ni molesta sin datos', async () => {
    const w = net({ body: '<form></form>' })
    await expect(requestReset(w, 'aldara')).rejects.toThrow('no ha admitido')
    const v = net({})
    await expect(requestReset(v, '  ')).rejects.toThrow('Escribe')
    expect(v.log).toEqual([])
  })
})

describe('descargas', () => {
  it('solo admite archivos de Umbría que no cambian nada', () => {
    expect(downloadUrl('/autorol/api/exportar/pdf/12?pageSize=A4')).toBe('https://www.comunidadumbria.com/autorol/api/exportar/pdf/12?pageSize=A4')
    expect(downloadUrl('/mensajeria/adjunto/5')).toContain('/mensajeria/adjunto/5')
    for (const bad of ['https://example.com/ficheros/a.png', '//example.com/ficheros/a', '/usuarios/cerrar', '/autorol/api/borrar/3', '/mensajeria/borrar/5', '/mensajeria/x/../../usuarios/cerrar']) expect(() => downloadUrl(bad), bad).toThrow('no se puede descargar')
  })
  it('el nombre no puede salirse de la carpeta', () => {
    expect(safeName('../../etc/passwd')).not.toMatch(/[\\/]/)
    expect(safeName('..')).toBe('archivo')
    expect(safeName('Mapa: "norte".pdf')).toBe('Mapa norte .pdf')
  })
  it('espera más por lo que tarda más', () => {
    expect(patience({ path: '/partidas/api/buscar-partida/1/?q=sol' })).toBeGreaterThan(patience({ path: '/partidas/api/get-novedades' }))
    expect(patience({ path: '/x', method: 'POST', file: { field: 'a', name: 'a', type: 'b', data: new Uint8Array() } })).toBeGreaterThan(patience({ path: '/x' }))
  })
})

describe('buscar en la web', () => {
  const data = { grupos: [{ tipo: 'mensaje', titulo: 'Mensajes', total: 3, resultados: [{ titulo: 'La <mark>puerta</mark>', fragmento: '', meta: 'Escena 1', url: '/partidas/mensaje/1' }, { titulo: '', fragmento: 'x', meta: '', url: '/partidas/mensaje/2' }] }, { tipo: 'otra', resultados: [] }] }
  it('lee el resumen y descarta lo que no conoce', () => {
    const [g, ...rest] = quick(data)
    expect(rest).toEqual([])
    expect(g.list.map((x) => x.title)).toEqual(['La puerta', 'Sin título'])
    expect(g.end).toBe(false)
    expect(quick(null)).toEqual([])
  })
  it('las páginas no repiten y terminan', () => {
    const g: Group = quick(data)[0], row = (n: number) => ({ url: `/partidas/mensaje/${n}`, title: '', meta: '', excerpt: '' })
    g.total = 9
    extend(g, 1, [row(1), row(2)]); expect([g.list.length, g.end]).toEqual([2, false])
    extend(g, 2, [row(3)]); expect([g.list.length, g.end]).toEqual([3, false])
    extend(g, 3, [row(3)]); expect([g.list.length, g.end]).toEqual([3, true])
  })
  it('resalta sin mirar tildes ni mayúsculas', () => {
    expect(marks('Un DRAGÓN rojo', 'dragon')).toEqual([{ t: 'Un ', hit: false }, { t: 'DRAGÓN', hit: true }, { t: ' rojo', hit: false }])
    expect(marks('nada', 'xyz')).toEqual([{ t: 'nada', hit: false }])
  })
  it('solo puede pedir la búsqueda', () => {
    const ok = (p: string) => AREA_GET.some((r) => r.test(p))
    expect(ok(pagePath(7, 'el rey & yo', 'mensaje', 2))).toBe(true)
    expect(ok('/partidas/buscar-texto?id_partida=7&texto_buscar=a&tipo=otro&pg=1')).toBe(false)
  })
})

describe('mensajes privados con archivos', () => {
  it('repite el campo por cada persona y archivo, como la web', () => {
    expect(account.pmSend('Hola', [3, 4], '<p>x</p>', [8, 9]).form).toEqual([['asunto', 'Hola'], ['destinatarios', 3], ['destinatarios', 4], ['texto', '<p>x</p>'], ['adjuntos', 8], ['adjuntos', 9]])
    expect(account.pmReply(5, [3], 'x', [8]).form).toEqual([['conversacion', 5], ['destinatarios', 3], ['texto', 'x'], ['adjuntos', 8]])
    expect(() => account.pmSend('a', Array.from({ length: 21 }, (_, i) => i), 'x', [])).toThrow('Como mucho 20')
  })
})

describe('anexos', () => {
  it('distingue una copia de una lista de textos', () => {
    const copy = { version: 1, carpetas: [{ titulo: 'A', items: [{}], carpetas: [{ titulo: 'B', items: [{}, {}] }] }] }
    expect(annexFile(JSON.stringify(copy, null, 2), 0)).toEqual({ kind: 'annex', json: JSON.stringify(copy), count: 3 })
    expect(annexFile('[{"titulo":"Uno","texto":"<p>x</p>"}]', 4)).toMatchObject({ kind: 'texts', count: 1 })
  })
  it('explica por qué no vale', () => {
    expect(() => annexFile('hola', 0)).toThrow('JSON')
    expect(() => annexFile('{"a":1}', 0)).toThrow('no es una copia')
    expect(() => annexFile('[{"titulo":"Uno","texto":"x"}]', 0)).toThrow('elige antes la carpeta')
    expect(() => annexFile('[{"titulo":"Uno"}]', 4)).toThrow('número 1')
  })
  it('elige la ruta según sea carpeta o partida', () => {
    expect(play.exportAnnex(9).path).toBe('/info/ppal/9?accion=exportar_anexos')
    expect(play.exportAnnex(9, 4).path).toBe('/info/carpeta/4?accion=exportar_anexos')
    expect(play.importAnnex(9, 0, '{}', 'Copia').form).toContainEqual(['carpeta_raiz', 'Copia'])
    expect(play.importAnnex(9, 4, '{}', 'Copia').form).not.toContainEqual(['carpeta_raiz', 'Copia'])
    expect(() => play.shareAnnex('otra', 4)).toThrow('no válida')
  })
})

it('la música del tablero se reconoce por su estado', () => {
  const path = '/musica/api/tablero/3/estado'
  expect(musicError(path, { estado: { pista: null }, error: false }, 200)).toBe('')
  expect(musicError(path, {}, 200)).toContain('tablero')
  expect(musicError('/musica/api/pista/3', { estado: {} }, 200)).not.toBe('')
})
