import { expect, it } from 'vitest'
import { Backend } from '../src/core/backend'
import type { Req, Res } from '../src/core/types'
import { memorySql } from './helpers'

const json = (b: unknown, status = 200, headers = {}): Res => ({ status, body: JSON.stringify(b), headers })
/** Escena 7 de la partida 1. `hidden` son los mensajes ocultos de la cadena. */
function web(role: string, hidden = 0) {
  const sent: any[] = [], log: string[] = [], w = { hidden, late: false, sent, log }
  const transport = async (r: Req): Promise<Res> => {
    log.push(`${r.method ?? 'GET'} ${r.path}`)
    if (r.path.includes('get-novedades')) return json({ [role]: { con_novedades: [], sin_novedades: [{ id: 1, titulo: 'P', rol: role, estado: 'J', url_imagen: '', ultimo_movimiento: null, novedades: [] }] } })
    if (r.path.includes('/nuevo-mensaje/')) return json({ cadena: { permitida: role === 'director', mensajes: w.hidden }, inicio: 'firma', escribiendo: [], emisores: [], destinatarios: [] })
    if (r.path.endsWith('/api/mensaje')) { sent.push(r.json); return w.late && !(r.json as any).colocar && (r.json as any).inicio ? json({ conflicto: { inicio: 1, publicados: [{ nombre: 'Aldara', inicio: 2, publicado: 3, detras: true }] } }, 409) : json({}, 201, { message_id: '55' }) }
    if (r.path.includes('/cadena/')) { sent.push(r.json); return w.late && !(r.json as any).colocar ? json({ conflicto: { inicio: 1, publicados: [{ nombre: 'Aldara', inicio: 2, publicado: 3, detras: true }] } }, 409) : json({ ok: true }) }
    return json({}, 404)
  }
  return { w, b: new Backend(memorySql(), transport, () => {}) }
}
const args = { game: 1, scene: 7, html: '<p>Hola</p>', from: 0, to: [5] }

it('no publica por sorpresa una cadena empezada en otro sitio', async () => {
  const { w, b } = web('director', 2)
  await b.refreshNews()
  await expect(b.post(args)).rejects.toThrow('2 mensajes ocultos')
  expect(w.sent).toHaveLength(0)
  // Sabiendo que está abierta, un mensaje normal es la forma de cerrarla.
  expect(await b.post({ ...args, seen: 2 })).toBe(55)
  expect(w.sent[0]).not.toHaveProperty('encadenar')
  expect(await b.post({ ...args, chain: true })).toBe(55)
  expect(w.sent[1]).toMatchObject({ encadenar: true, editando: false })
})
it('solo pregunta por la cadena a quien dirige y con mensajes nuevos', async () => {
  const player = web('jugador')
  await player.b.refreshNews(); await player.b.post(args)
  expect(player.w.log.some((l) => l.includes('nuevo-mensaje'))).toBe(false)
  const gm = web('director', 1)
  await gm.b.refreshNews(); await gm.b.post({ ...args, msg: 9 }); await gm.b.post({ ...args, rolling: true })
  expect(gm.w.log.some((l) => l.includes('nuevo-mensaje'))).toBe(false)
  expect(gm.w.sent[0]).toMatchObject({ editando: true, id_mensaje: 9 })
})
it('un mensaje guardado para tirar dados se termina como nuevo y puede ir en la cadena', async () => {
  const { w, b } = web('director', 1)
  await b.refreshNews(); await b.post({ ...args, msg: 9, provisional: true, chain: true, seen: 1, start: 'firma' })
  expect(w.sent[0]).toMatchObject({ editando: false, id_mensaje: 9, encadenar: true, inicio: 'firma' })
})
it('si alguien publica entretanto conserva el borrador hasta elegir el sitio', async () => {
  const { w, b } = web('jugador')
  w.late = true
  b.putDraft({ key: 'k', game: 1, scene: 7, msg: 0, title: '', data: { html: 'x' } })
  const r = await b.post({ ...args, start: 'firma', draft: 'k' })
  expect(r).toMatchObject({ publicados: [{ nombre: 'Aldara' }] }); expect(b.draft('k')).toBeTruthy()
  expect(await b.post({ ...args, start: 'firma', draft: 'k', place: 'final' })).toBe(55)
  expect(w.sent[1].colocar).toBe('final'); expect(b.draft('k')).toBeFalsy()
})
it('publica o descarta la cadena y actualiza la copia local', async () => {
  const { w, b } = web('director', 1), row = (id: number, oculto: string | null) => ({ id, texto: '', notas: '', footnotes: '', fecha: id, leido: true, gm_only: false, emisor: { nombre: 'D', url: '' }, destinatarios: [], tiradas: [], encuestas: [], tableros: [], etiquetas: [], permisos: { borrar: true, editar: true }, permalink: '', oculto }) as any
  const put = () => b.db.putPage(7, 1, 1, { pages: 1, messages: 2, cadena: 1, escena: { title: 'E' }, partida: { id: 1, title: 'P' } }, [row(1, null), row(2, 'cadena')])
  put(); expect(b.cachedPage(7)?.chain).toBe(1)
  w.late = true; expect(await b.endChain(7, 'publicar')).toMatchObject({ inicio: 1 })
  expect(b.cachedPage(7)?.messages[1].oculto).toBe('cadena')
  await b.endChain(7, 'publicar', 'inicio'); expect(b.cachedPage(7)?.messages[1].oculto).toBeNull()
  put(); w.late = false; await b.endChain(7, 'descartar'); expect(b.cachedPage(7)?.messages.map((m) => m.id)).toEqual([1])
})
it('lo que espera en la cola no pregunta dónde va ni guarda la hora de inicio', async () => {
  const { b } = web('jugador')
  b.queue({ ...args, start: 'firma', place: 'inicio', chain: true }, 'E', Date.now() + 1e6)
  expect(b.outbox()[0].args).toEqual({ ...args, chain: true })
})
