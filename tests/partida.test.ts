import { afterEach, expect, it, vi } from 'vitest'
import { Backend } from '../src/core/backend'
import { parseScenes } from '../src/core/html'
import { canPost, finished } from '../src/core/scene-status'
import { fuzzy, rankBy } from '../src/core/search'
import { characterEntries, cleanEntry } from '../src/core/wiki'
import type { Msg } from '../src/core/types'
import { byStatus } from '../src/ui/lib/timeline'
import { FakeUmbria, memorySql } from './helpers'

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })
const local = () => new Backend(memorySql(), new FakeUmbria().transport, () => {})
const msg = (id: number, texto: string, fecha = id, nombre = 'Lía') =>
  ({ id, texto, fecha, emisor: { nombre, url: '' } }) as Msg
const put = (b: Backend, scene: number, rows: Msg[], game = 1, extra = {}) => b.db.putPage(scene, game, 1, {
  pages: 1, messages: rows.length, escena: { title: 'Escena ' + scene }, partida: { id: game, title: 'P' }, ...extra,
}, rows)

it('clasifica las escenas por el estado explícito y recuerda los cierres al refrescar la lista', () => {
  const b = local()
  const html = ['data-finalizada="0"', 'data-finalizada="1"', ''].map((flag, i) =>
    '<div class="scene scene-type-j" data-id="' + (i + 1) + '" ' + flag + '><h2><a href="/partidas/escena/1/">E</a></h2><div class="scene__description"><div class="scene-closed">Cerrada</div></div></div>').join('')
  const scenes = parseScenes(html, 1)
  b.db.putScenes(1, scenes)
  expect(byStatus(b.db.scenes(1)).map(g => g.scenes.map(s => s.id))).toEqual([[1], [2], [3]])
  put(b, 3, [])
  expect(b.cachedPage(3)?.finished).toBeUndefined()
  expect(b.localScenes(1)[2].finished).toBeUndefined()
  put(b, 3, [], 1, { escena_finalizada: '1' })
  b.db.putScenes(1, scenes)
  expect(b.cachedPage(3)?.finished).toBe(true)
  expect(b.localScenes(1)[2].finished).toBe(true)
  put(b, 3, [], 1, { escena_finalizada: '0' })
  expect(b.cachedPage(3)?.finished).toBe(false)
  expect(finished({ escena: { finalizada: 'false' } })).toBe(false)
  expect(canPost(false, false, false)).toBe(false)
  expect(canPost(false, undefined, false)).toBe(true)
  expect(canPost(true, undefined, false)).toBe(false)
  expect(canPost(true, false, false)).toBe(false)
  expect(canPost(true, true, false)).toBe(true)
  expect(canPost(true, false, true)).toBe(true)
})

it('la dirección recibe cierres y reaperturas del listado sin leer los mensajes ni añadir escenas ocultas', async () => {
  const web = new FakeUmbria()
  let closed = '1', status = 200
  const b = new Backend(memorySql(), async r => r.path.includes('escenas-enlace') ? {
    status, headers: {}, body: JSON.stringify({ escenas: [{ id: '7', finalizada: closed }, { id: 8, finalizada: false }] }),
  } : web.transport(r), () => {})
  b.db.setKv('games', [{ id: 1, title: 'P', role: 'director' }])
  expect((await b.scenes(1, true)).map(s => [s.id, s.finished])).toEqual([[7, true]])
  closed = '0'
  status = 403
  expect((await b.scenes(1, true))[0].finished).toBe(true)
  status = 200
  expect((await b.scenes(1, true))[0].finished).toBe(false)
  expect(web.log.some(x => x.includes('/mensajes'))).toBe(false)
})

it('no confunde los permisos con el cierre ni los botones de edición con el estado', () => {
  expect(finished({ permissions: { nuevo_mensaje: false } })).toBeUndefined()
  expect(finished({ escena_finalizada: ' True ', permissions: { nuevo_mensaje: true } })).toBe(true)
  const html = "<div data-id='9' class='scene scene-closed scene-type-j'><h2><a href='/partidas/escena/9/'>C</a></h2></div>" +
    "<div data-id='8' class='scene scene-type-f'><button title='Cerrar escena'></button><div class='scene__description'><i title='Escena cerrada'></i></div></div>"
  expect(parseScenes(html, 1).map(s => [s.id, s.finished])).toEqual([[9, true], [8, undefined]])
})

it('da las escenas cerradas de todas las partidas y avisa cuando una cambia', async () => {
  const web = new FakeUmbria(), seen: string[] = [], b = new Backend(memorySql(), web.transport, (e) => seen.push(e))
  put(b, 7, [], 1, { escena_finalizada: false })
  put(b, 8, [], 1, { escena_finalizada: true })
  put(b, 9, [], 1, {})
  expect(b.closedScenes()).toEqual([8])
  Object.assign(b, { sceneForm: async () => ({ id_escena: 7, texto_escena: '', escena_finalizada: true }) })
  await b.sceneEdit(7)
  expect(b.closedScenes()).toEqual([7, 8])
  expect(seen).toContain('scenes')
})

it('revalida solo los falsos ambiguos de la caché anterior al migrar', () => {
  const sql = memorySql(), b = new Backend(sql, new FakeUmbria().transport, () => {})
  put(b, 7, [], 1, { escena_finalizada: false })
  put(b, 8, [], 1, { escena_finalizada: true })
  b.db.delKv('sceneStatusV2')
  const after = new Backend(sql, new FakeUmbria().transport, () => {})
  expect(after.cachedPage(7)?.finished).toBeUndefined()
  expect(after.cachedPage(8)?.finished).toBe(true)
  after.db.setFinished(7, false)
  expect(after.cachedPage(7)?.finished).toBe(false)
  expect(JSON.parse(after.db.pageInfo(7)!.info)).not.toHaveProperty('recheckStatus')
})

it('ordena nombres por título, palabras, abreviaturas y errores de teclado', () => {
  const names = ['Dragno', 'El dragón gris', 'Dragones', 'Dragón del sur', 'Dragón', 'Niebla']
  expect(rankBy(names, 'dragon', n => n)).toEqual(['Dragón', 'Dragón del sur', 'El dragón gris', 'Dragones', 'Dragno'])
  expect(fuzzy('edg', names[1])).toBeGreaterThan(0)
  expect(fuzzy('gris drgaón', names[1])).toBeGreaterThan(0)
  expect(fuzzy('dragno', names[4], false)).toBe(0)
  expect(fuzzy('sol', 'sal')).toBe(0)
})

it('prioriza frase, palabras y prefijo antes de ampliar el vocabulario, sin duplicados al paginar', () => {
  const b = local()
  put(b, 7, [msg(1, 'Dragón taberna'), msg(2, 'Taberna del dragón'), msg(3, 'Dragones tabernas'), msg(4, 'Dragan taberna')])
  put(b, 8, [msg(5, 'Dragón taberna')], 2)
  const search = (q: string, extra = {}) => b.search({ q, game: 1, ...extra }).hits
  const hits = search('dragon taberna')
  expect(hits.map(h => h.id)).toEqual([1, 2, 3, 4])
  expect(hits.map(h => h.similar)).toEqual([false, false, false, true])
  expect(search('dragon taberna', { offset: 2, limit: 2 })).toEqual(hits.slice(2))
  expect(search('dragon taberna', { offset: 1, limit: 2 })).toEqual(hits.slice(1, 3))
  expect(search('dragno tabrena').map(h => h.id).sort()).toEqual([1, 2])
  expect(search('dragno tabrena', { order: 'new', from: 1500 }).map(h => h.id)).toEqual([2])
  expect(search('"dragno" tabrena')).toHaveLength(0)
  expect(search('"dragon taberna"').map(h => h.id)).toEqual([1])
  expect(search('dragno tabrena', { approximate: false })).toHaveLength(0)
  put(b, 9, [msg(6, 'filibustero')])
  expect(search('filibustreo').map(h => h.id)).toEqual([6])
})

it('los números de partida siguen fecha e id sin mezclar partidas y distinguen los huecos', () => {
  const b = local(), now = Date.now() / 1000
  b.db.setKv('scenesAt:1', Date.now())
  put(b, 7, [msg(2, 'A', now - 10), msg(4, 'B', now)])
  put(b, 8, [msg(1, 'C', now - 800000, 'Alba'), msg(3, 'D', now)])
  put(b, 9, [msg(5, 'E', now)], 2)
  expect(b.gamePositions(1, 7)).toEqual({ partial: false, numbers: { 2: 2, 4: 4 } })
  expect(b.gameOverview(1)).toMatchObject({ total: 4, week: 3, authors: 2 })
  expect(b.gameOverview(1).latest.map(m => m.id)).toEqual([4, 3, 2, 1])
  put(b, 8, [msg(1, 'C', now - 800000)], 1, { pages: 2, messages: 2 })
  expect(b.gamePositions(1, 7)).toEqual({ partial: true, numbers: { 2: 1, 4: 1 } })
})

it('la indexación automática completa la partida, restaura el primer pendiente y evita descargarla dos veces', async () => {
  vi.useFakeTimers()
  const web = new FakeUmbria(), b = new Backend(memorySql(), web.transport, () => {})
  web.add(28); web.add(17, true)
  await b.indexGame(1, false, true)
  await vi.advanceTimersByTimeAsync(12_000)
  expect(b.gameOverview(1).total).toBe(45)
  expect(web.unreadFrom).toBe(129)
  expect(b.indexStatus()[0]).toMatchObject({ done: 1, total: 1, failed: 0 })
  const before = web.log.slice()
  await b.indexGame(1, false, true)
  await vi.advanceTimersByTimeAsync(5_000)
  expect(web.log).toEqual(before)
  b.db.sql.run('delete from pages where scene=7 and page=1')
  await b.indexGame(1, false, true)
  await vi.advanceTimersByTimeAsync(5_000)
  // Recién intentada: no se insiste, pero el hueco queda a la vista y se puede reintentar a mano.
  expect(web.log).toEqual(before)
  expect(b.indexStatus()[0]).toMatchObject({ done: 1, total: 1, failed: 1 })
  await vi.advanceTimersByTimeAsync(3_600_000)
  await b.indexGame(1, false, true)
  await vi.advanceTimersByTimeAsync(10_000)
  expect(b.db.missingScenes(1)).toEqual([])
  expect(web.unreadFrom).toBe(129)
})

it('una partida ya descargada solo se revisa donde hay novedades, y entera una vez por semana', async () => {
  vi.useFakeTimers()
  const web = new FakeUmbria(), b = new Backend(memorySql(), web.transport, () => {})
  const scenes = () => web.log.filter(l => l.includes('/mensajes')).length, DAY = 86_400_000
  const visit = async () => { const n = scenes(); await b.indexGame(1, false, true); await vi.advanceTimersByTimeAsync(10_000); return scenes() - n }
  web.add(25)
  expect(await visit()).toBeGreaterThan(0)
  await vi.advanceTimersByTimeAsync(2 * DAY)
  expect(await visit()).toBe(0)
  b.db.setKv('games', [{ id: 1, title: 'P', unread: 1, news: [{ id: 7, title: 'Taberna', cantidad: 1, fecha: new Date().toISOString() }] }])
  expect(await visit()).toBeGreaterThan(0)
  // La misma novedad no se repite al volver a la partida; otra más reciente sí, aunque no haya pasado una hora.
  expect(await visit()).toBe(0)
  b.db.setKv('games', [{ id: 1, title: 'P', unread: 1, news: [{ id: 7, title: 'Taberna', cantidad: 1, fecha: new Date().toISOString() }] }])
  expect(await visit()).toBeGreaterThan(0)
  b.db.setKv('games', [{ id: 1, title: 'P', unread: 0, news: [] }])
  // La consulta de novedades solo rejuveneció la última página.
  web.msgs[0].texto = '<p>Faro antiguo</p>'
  await vi.advanceTimersByTimeAsync(6 * DAY)
  expect(await visit()).toBeGreaterThan(0)
  expect(b.search({ q: '"Faro antiguo"' }).hits.map(h => h.id)).toEqual([101])
  expect(await visit()).toBe(0)
  web.msgs[0].texto = '<p>Puerto seco</p>'
  await b.indexGame(1)
  await vi.advanceTimersByTimeAsync(10_000)
  expect(b.search({ q: '"Puerto seco"' }).hits.map(h => h.id)).toEqual([101])
  expect(b.search({ q: '"Faro antiguo"' }).hits).toEqual([])
})

it('la enciclopedia añade PNJ visibles y conserva las notas aunque se use un alias', () => {
  const notes = cleanEntry({ id: 'm', name: 'Faro', aliases: ['El Guardián'], text: 'Una pista', kind: 'pnj', game: 1 })
  const entries = characterEntries(1, [notes], { pnjs: [{ id: 8, nombre: 'El Guardian', imagen: 'g' }] },
    [{ id: 8, nombre: 'El Guardián' }, { id: 9, nombre: 'Lina', tipo: 'PNJ', jugadores: [{}] }, { id: 10, nombre: 'Clara', jugadores: [{}] }])
  expect(entries.map(e => e.kind)).toEqual(['pnj', 'pnj', 'pj'])
  expect(entries[0]).toMatchObject({ name: 'Faro', char: 8, text: 'Una pista', image: 'g' })
  expect(notes.char).toBeUndefined()
})

it('Música descarta errores guardados y traduce indicadores booleanos, incluso con HTTP 200', async () => {
  const url = '/musica/api/partida/1/biblioteca'
  const b = new Backend(memorySql(), async r => r.path === url
    ? { status: 403, body: JSON.stringify({ error: true, mensaje: 'Biblioteca de dirección' }), headers: {} }
    : { status: 200, body: JSON.stringify({ error: true }), headers: {} }, () => {})
  b.db.setKv('get:' + url, { error: true })
  await expect(b.cached(url)).rejects.toThrow('Biblioteca de dirección')
  await expect(b.fresh('/musica/api/pista/8')).rejects.toThrow('Esta pista no está disponible')
  const track = '<span class="umbria-pista" data-pista="8">Niebla · ▶</span>'
  put(b, 7, [msg(1, track), msg(2, track + '<span data-pista="4">No es pista</span>')])
  expect(b.sharedMusic(1)).toEqual([{ id: 8, titulo: 'Niebla', scene: 7, msg: 2 }])
  expect(b.sharedMusic(2)).toEqual([])
})

it('reabrir restaura el hueco, la pestaña fijada y el lado, incluso si se había cerrado la columna', async () => {
  vi.useFakeTimers()
  vi.stubGlobal('window', { desktop: { on: () => {}, call: async () => ({}) } })
  const { open, reopen, close, state, paneTabs, pin } = await import('../src/ui/lib/store')
  const scene = (id: number, pane: 0 | 1) => open({ kind: 'scene', title: String(id), scene: id }, false, pane)
  const ids = (n: number) => paneTabs(n).map(t => t.scene)
  scene(1, 0); scene(2, 0); scene(3, 0)
  close('scene:2'); scene(4, 0); reopen()
  expect(ids(0)).toEqual([1, 2, 3, 4])
  expect(state.active).toBe('scene:2')
  pin('scene:1'); close('scene:1'); reopen()
  expect(paneTabs(0)[0]).toMatchObject({ scene: 1, pin: true })
  scene(5, 1); close('scene:5'); reopen()
  expect(ids(1)).toEqual([5])
  close('scene:5'); scene(5, 1); reopen()
  expect(ids(1)).toEqual([5])
  close('scene:4'); close('scene:3'); close('scene:2'); close('scene:1'); reopen(); reopen()
  expect(ids(0)).toEqual([1, 2])
  expect(ids(1)).toEqual([5])
})
