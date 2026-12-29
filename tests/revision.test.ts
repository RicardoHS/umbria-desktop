// Pruebas sin tráfico real y sin acceso a los perfiles de Electron.
import { EventEmitter } from 'node:events'
import { afterEach, expect, it, vi } from 'vitest'
import { Backend } from '../src/core/backend'
import { Net } from '../src/core/net'
import { restoreCookies } from '../src/main/session'
import { webUrl } from '../src/ui/lib/weburl'
import { Realtime } from '../src/main/chat'
import { FakeUmbria, memorySql } from './helpers'

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

function conCuenta(web = new FakeUmbria(), evento: (e: string, p?: any) => void = () => {}) {
  const b = new Backend(memorySql(), web.transport, evento)
  b.user = { id: 27, name: 'Persona A' }
  b.db.setKv('owner', b.user.id)
  b.db.setKv('user', b.user)
  return b
}

it('vaciar la caché con sesión conserva el acceso al borrador y las notas', async () => {
  const b = conCuenta()
  b.putDraft({ key: 'k', game: 1, scene: 7, msg: 0, title: 'T', data: { html: 'texto' } })
  b.setPref('notes:1', 'nota')
  await b.clearCache()
  expect.soft(b.draft('k')?.data.html).toBe('texto')
  expect(b.pref('notes:1')).toBe('nota')
})

it('una cuenta no hereda la clave del modelo de otra cuenta', async () => {
  const web = new FakeUmbria(), normal = web.transport
  web.transport = async r => r.path === '/'
    ? { status: 200, body: 'NATILLA.usuarioId = 55', headers: {} }
    : normal(r)
  const b = conCuenta(web)
  b.putDraft({ key: 'privado', game: 1, scene: 7, msg: 0, title: 'T', data: { html: 'texto' } })
  b.setPref('ai', { url: 'https://example.invalid', model: 'modelo', key: 'ficticia' })
  expect((await b.whoami('Persona B'))?.id).toBe(55)
  expect(b.stats().drafts).toBe(0)
  expect(b.drafts()).toEqual([])
  expect(b.pref('ai')).toBeNull()
  expect(b.db.kv('pref:27|ai')?.v.key).toBe('ficticia')
})

it('salir sin red elimina la copia de la cookie de sesión', async () => {
  const web = new FakeUmbria(), b = conCuenta(web)
  b.db.setKv('pref:cookies', [{ name: 'sessionid', value: 'sesion-simulada' }])
  web.fail = () => true
  await b.logout()
  expect(b.db.kv('pref:cookies')?.v?.some((c: any) => c.name === 'sessionid') ?? false).toBe(false)
})

it('tras una respuesta 401, reiniciar no restaura el usuario caducado', async () => {
  const web = new FakeUmbria()
  web.transport = async () => ({ status: 401, body: '{}', headers: {} })
  const b = conCuenta(web)
  await expect(b.refreshNews()).rejects.toThrow()
  expect(b.me()).toBeNull()
  expect(new Backend(b.db.sql, web.transport, () => {}).me()).toBeNull()
})

it('una lectura tardía de A no llega a B tras cerrar sesión', async () => {
  const web = new FakeUmbria(), normal = web.transport
  let soltar!: () => void
  const espera = new Promise<void>(ok => { soltar = ok })
  const ruta = '/mensajeria/api/conversacion/12'
  let respondioA = false
  web.transport = async r => {
    if (r.path === '/') return { status: 200, body: 'NATILLA.usuarioId = 55', headers: {} }
    if (r.path !== ruta) return normal(r)
    if (respondioA) return { status: 200, body: '{"asunto":"B"}', headers: {} }
    respondioA = true
    await espera
    return { status: 200, body: '{"asunto":"A"}', headers: {} }
  }
  const b = conCuenta(web)
  const pendiente = b.cached(ruta).catch(() => undefined)
  await b.logout()
  soltar()
  await pendiente
  expect((await b.whoami('Persona B'))?.id).toBe(55)
  expect((await b.cached(ruta)).data.asunto).toBe('B')
})

it('un 401 simultáneo impide que otra lectura rellene la caché recién vaciada', async () => {
  const web = new FakeUmbria()
  web.transport = async r => ({ status: r.path.endsWith('/1') ? 200 : 401, headers: {}, body: '{"asunto":"A"}' })
  const b = conCuenta(web), path = '/mensajeria/api/conversacion/'
  await Promise.allSettled([b.cached(path + '1'), b.cached(path + '2')])
  expect(b.me()).toBeNull()
  expect(b.db.kv('get:' + path + '1')).toBeUndefined()
})

it('sin socket y tras tres fallos el sondeo se recupera solo al volver la red', async () => {
  vi.useFakeTimers()
  const web = new FakeUmbria(), b = conCuenta(web)
  web.fail = () => true
  await b.start()
  try {
    await vi.advanceTimersByTimeAsync(150_000)
    const intentos = web.log.length
    expect(intentos).toBeGreaterThanOrEqual(3)
    web.fail = null
    await vi.advanceTimersByTimeAsync(900_000)
    expect(web.log.length).toBeGreaterThan(intentos)
    expect(b.games()).toHaveLength(1)
  } finally { b.stop() }
})

it('un aviso distingue el incremento de mensajes del total pendiente', async () => {
  const web = new FakeUmbria(), cantidades: number[] = []
  const b = conCuenta(web, (e, p) => { if (e === 'arrived') cantidades.push(p[0].n) })
  web.add(2, true)
  await b.refreshNews()
  web.add(1, true)
  await b.refreshNews()
  expect(cantidades).toEqual([1])
})

it('si falla la descarga de la única escena no se anuncia índice completo sin errores', async () => {
  vi.useFakeTimers()
  const web = new FakeUmbria(), progreso: any[] = []
  const b = conCuenta(web, (e, p) => { if (e === 'indexing') progreso.push(p) })
  web.fail = r => r.path.includes('/mensajes')
  await b.indexGame(1)
  await vi.advanceTimersByTimeAsync(1500)
  expect(web.log.some(x => x.includes('/mensajes'))).toBe(true)
  expect(b.cachedPage(7)).toBeNull()
  expect(progreso.at(-1)).toEqual({ game: 1, done: 1, total: 1, failed: 1 })
})

it('el refresco automático del socket respeta un 429 con Retry-After de 60 s', async () => {
  vi.useFakeTimers()
  const web = new FakeUmbria(), normal = web.transport
  web.transport = async r => r.path === '/ocupado'
    ? { status: 429, body: '{}', headers: { 'retry-after': '60' } }
    : normal(r)
  const b = conCuenta(web)
  await b.net.send({ path: '/ocupado' })
  expect(b.net.calm).toBe(false)
  const rt = new Realtime({} as any, b, () => {})
  let aviso!: () => void
  vi.spyOn(rt.sock, 'on').mockImplementation((_ns, nombre, cb) => {
    if (nombre === 'notification') aviso = cb
  })
  try {
    rt.listen()
    aviso()
    await vi.advanceTimersByTimeAsync(10_000)
    aviso()
    await vi.advanceTimersByTimeAsync(49_999)
    expect(web.log).toEqual([])
    await vi.advanceTimersByTimeAsync(2000)
    expect(web.log).toEqual(['GET /partidas/api/get-novedades?panel=1', 'GET /mensajeria/api/bandeja?carpeta=entrada&pagina=1'])
  } finally { rt.close() }
})

it('límite documentado de cuatro lecturas de usuario y una de fondo', async () => {
  vi.useFakeTimers()
  let peticiones = 0, pico = 0
  const red = new Net(async () => {
    pico = Math.max(pico, ++peticiones)
    await new Promise(resolve => setTimeout(resolve, 50))
    peticiones--
    return { status: 200, body: '{}', headers: {} }
  })
  const todas = [red.send({ path: '/fondo', bg: true }),
    ...[1, 2, 3, 4, 5, 6].map(n => red.send({ path: '/lectura/' + n }))]
  await vi.advanceTimersByTimeAsync(1500)
  await Promise.all(todas)
  expect(pico).toBeLessThanOrEqual(5)
})

it('tablero integrado, cambia de sala y al reconectar recupera solo la última', async () => {
  vi.useFakeTimers()
  const canales: Simulado[] = []
  class Simulado {
    readyState = 1
    escritos: string[] = []
    onmessage?: (m: { data: string }) => void
    onclose?: () => void
    constructor() { canales.push(this) }
    send(p: string) { this.escritos.push(p) }
    close() { this.readyState = 3 }
    recibe(data: string) { this.onmessage!({ data }) }
  }
  vi.stubGlobal('WebSocket', Simulado)
  const ses = { cookies: { get: async () => [{ value: 'sesion-inventada' }] } }
  const avisos: any[] = []
  const rt = new Realtime(ses as any, conCuenta(), (e, p) => { if (e === 'board') avisos.push(p) })
  try {
    rt.listen()
    rt.board({ open: 11 })
    await vi.advanceTimersByTimeAsync(0)
    const a = canales[0]
    a.recibe('0{}')
    expect(a.escritos.some(x => x.startsWith('40/tableros?') && x.endsWith('tablero_id=11,'))).toBe(true)
    a.recibe('40/tableros,')
    rt.board({ open: 22 })
    expect(a.escritos.at(-2)).toBe('41/tableros,')
    expect(a.escritos.at(-1)).toContain('tablero_id=22,')
    a.recibe('40/tableros,')
    a.onclose!()
    expect(avisos.at(-1)).toEqual({ board: 22, up: false })
    await vi.advanceTimersByTimeAsync(3000)
    expect(canales).toHaveLength(2)
    const b = canales[1]
    b.recibe('0{}')
    const salas = b.escritos.filter(x => x.startsWith('40/tableros?'))
    expect(salas).toHaveLength(1)
    expect(salas[0]).toContain('tablero_id=22,')
    b.recibe('40/tableros,')
    expect(avisos.at(-1)).toEqual({ board: 22, up: true })
    b.recibe('42/tableros,["emision-io",{"evento":"refrescar-marcadores"}]')
    expect(avisos.at(-1)).toEqual({ board: 22, event: { evento: 'refrescar-marcadores' } })
  } finally { rt.close() }
})

it('preserva marcas al vaciar, las retira al salir y no restaura claves globales sin dueño', async () => {
  const b = conCuenta()
  b.db.sql.run('insert into marks values(7, 101)')
  b.db.setKv('pref:ai', { key: 'anterior' })
  b.db.delKv('owner')
  const otro = new Backend(b.db.sql, new FakeUmbria().transport, () => {})
  expect(otro.db.kv('owner')?.v).toBe(27)
  expect(otro.db.kv('pref:ai')).toBeUndefined()
  await otro.clearCache()
  expect(otro.db.sql.get('select message from marks')?.message).toBe(101)
  await otro.logout()
  expect(otro.db.sql.all('select * from marks')).toEqual([])
  expect(otro.db.kv('owner')).toBeUndefined()
})

it('el cierre corta escrituras en cola, respuestas en curso y avisos antiguos', async () => {
  const web = new FakeUmbria(), events: string[] = []
  const normal = web.transport
  let release!: () => void
  const pause = new Promise<void>((ok) => { release = ok })
  const hits: string[] = []
  const b = new Backend(memorySql(), async (r, signal) => {
    hits.push(r.path)
    if (!r.path.includes('/mensajes')) return normal(r)
    await pause
    expect(signal?.aborted).toBe(true)
    return { status: 401, headers: {}, body: '{}' }
  }, (e) => events.push(e))
  b.net.limits.user = 1
  const page = b.openPage(7).catch((e) => e.message)
  const write = b.sendPm('tema', [1], 'hola').catch((e) => e.message)
  const close = b.logout()
  release()
  await close
  expect(await page).toMatch(/sesión/)
  expect(await write).toMatch(/sesión/)
  expect(hits).toEqual(['/partidas/api/escena/7/mensajes', '/usuarios/cerrar'])
  expect(events).toEqual(['session'])
  expect(b.cachedPage(7)).toBeNull()
})

it('un 401 de la bandeja no emite sincronización ni recupera la sesión anterior', async () => {
  const web = new FakeUmbria(), normal = web.transport, events: string[] = []
  web.transport = async r => r.path.includes('bandeja') ? { status: 401, headers: {}, body: '{}' } : normal(r)
  const b = conCuenta(web, (e) => events.push(e))
  await expect(b.refreshNews()).rejects.toMatchObject({ status: 401 })
  expect(events).not.toContain('synced')
  expect(b.me()).toBeNull()
  expect(b.games()).toEqual([])
})

it('el contador de privados se recupera sin hacer otra petición y se reinicia al salir', async () => {
  const web = new FakeUmbria(), normal = web.transport
  web.transport = async r => r.path.includes('bandeja') ? { status: 200, headers: {}, body: '{"contadores":{"sin_leer":{"entrada":3}}}' } : normal(r)
  const b = conCuenta(web)
  await b.refreshNews()
  const restored = new Backend(b.db.sql, web.transport, () => {})
  expect(restored.pmCount()).toBe(3)
  expect(web.log).toHaveLength(1)
  await restored.logout()
  expect(restored.pmCount()).toBe(0)
})

it('al cerrar sin red se limpian Chromium, la base y un guardado diferido en curso', async () => {
  vi.useFakeTimers()
  const cookie = { name: 'sessionid', value: 'sesion-inventada', domain: '.comunidadumbria.com' }
  let jar = [cookie], unblock!: () => void
  const cookies = Object.assign(new EventEmitter(), {
    get: vi.fn(async () => jar.slice()),
    remove: async () => { jar = [] },
    set: async () => { jar = [cookie] },
    flushStore: async () => {},
  })
  const ses = { cookies, clearStorageData: vi.fn(async () => { jar = [] }) }
  const b = conCuenta()
  const controller = await restoreCookies(ses as any, b.db)
  expect(b.db.kv('pref:cookies')?.v[0].name).toBe('sessionid')
  cookies.get.mockImplementationOnce(() => new Promise(resolve => { unblock = () => resolve([cookie]) }))
  cookies.emit('changed', null, cookie)
  await vi.advanceTimersByTimeAsync(250)
  const offline = new Backend(b.db.sql, async () => { throw new Error('Sin red') }, () => {}, controller.clear)
  await offline.logout()
  unblock()
  await vi.advanceTimersByTimeAsync(500)
  expect(ses.clearStorageData).toHaveBeenCalledOnce()
  expect(jar).toEqual([])
  expect(b.db.kv('pref:cookies')).toBeUndefined()
  await controller.detach()
  expect(cookies.listenerCount('changed')).toBe(0)
})

it('no duplica índices y reintenta solo la escena fallida', async () => {
  vi.useFakeTimers()
  const web = new FakeUmbria(), normal = web.transport
  web.add(2)
  web.transport = async r => {
    const res = await normal(r)
    if (r.path.includes('refresh-escenas')) res.body += res.body.replaceAll('7', '8')
    return res
  }
  web.fail = r => r.path.includes('/8/mensajes')
  const b = conCuenta(web)
  await Promise.all([b.indexGame(1), b.indexGame(1)])
  await b.indexGame(1)
  await vi.advanceTimersByTimeAsync(8_000)
  expect(b.indexStatus()).toEqual([{ game: 1, total: 2, done: 2, failed: 1 }])
  web.fail = null
  await b.indexGame(1, true)
  await vi.advanceTimersByTimeAsync(3000)
  expect(web.log.filter(x => x.includes('refresh-escenas'))).toHaveLength(1)
  expect(web.log.filter(x => x.includes('/7/mensajes'))).toHaveLength(1)
  expect(web.log.filter(x => x.includes('/8/mensajes'))).toHaveLength(2)
  expect(b.indexStatus()).toEqual([{ game: 1, total: 2, done: 2, failed: 0 }])
})

it('la espera HTTP por fecha no se acorta si otra petición falla al mismo tiempo', async () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-28T22:00:00Z'))
  const web = new FakeUmbria(), normal = web.transport
  web.transport = async r => {
    if (r.path === '/ocupado') return { status: 503, body: '', headers: { 'retry-after': new Date(Date.now() + 60_000).toUTCString() } }
    if (r.path === '/error') throw new Error('Sin red')
    return normal(r)
  }
  const b = conCuenta(web)
  await b.net.send({ path: '/ocupado' })
  await b.net.send({ path: '/error' }).catch(() => {})
  const task = b.fresh('/mensajeria/api/bandeja', true)
  await vi.advanceTimersByTimeAsync(59_999)
  expect(web.log).toEqual([])
  await vi.advanceTimersByTimeAsync(1)
  await task
  expect(web.log).toHaveLength(1)
})

it('el enlace de un combate abierto desde el tablero usa la partida hasta seleccionar escena', () => {
  const tab = { id: 'combate', title: 'Combate', kind: 'combat' as const, game: 12 }
  expect(webUrl(tab)).toMatch(/\/partidas\/jugar\/12$/)
  expect(webUrl({ ...tab, scene: 7 })).toMatch(/\/partidas\/escena\/7\/$/)
})
