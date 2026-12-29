import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ALERTS, turnNotice } from '../src/core/alerts'
import { Backend } from '../src/core/backend'
import { missingRolls } from '../src/core/lead'
import { merge, prune, type SyncItem } from '../src/core/sync'
import { awake, due, MOVES, toTurns } from '../src/core/turns'
import { cleanEntry, matcher } from '../src/core/wiki'
import { zip } from '../src/core/zip'
import { Sync, type SyncConfig } from '../src/main/sync'
import { route } from '../src/ui/lib/route'
import { FakeUmbria, memorySql } from './helpers'

const dir = () => mkdtempSync(join(tmpdir(), 'umbria-'))
const backend = (web = new FakeUmbria(), emit: any = () => {}, sql = memorySql()) => { const b = new Backend(sql, web.transport, emit); b.user = { id: 5, name: 'Yo' } as any; b.db.setKv('owner', 5); return b }
afterEach(() => vi.useRealTimers())

describe('te toca', () => {
  const e = (id: number, x = {}) => ({ id, titulo: `E${id}`, pendiente: true, partida: { id: 1, titulo: 'P' }, rol: 'jugador', dias_espera: 4, ultimo_en_escribir: 'Ana', ...x })
  it('solo cuenta lo pendiente y pone primero lo que se pasa de plazo', () => {
    const t = toTurns({ escenas: [e(1), e(2, { pendiente: false }), e(3, { supera_plazo: true, dias_espera: 2 }), e(4, { silenciada: true })] })
    expect(t.map((x) => x.id)).toEqual([3, 1])
    expect(toTurns(undefined)).toEqual([])
  })
  it('lo aplazado vuelve cuando pasa el tiempo o escribe otra persona', () => {
    const t = toTurns({ escenas: [e(1)] })
    expect(awake(t, { 1: { until: 100, last: 'Ana' } }, 50)).toEqual([])
    expect(awake(t, { 1: { until: 100, last: 'Ana' } }, 150)).toHaveLength(1)
    expect(awake(t, { 1: { until: 100, last: 'Leo' } }, 50)).toHaveLength(1)
  })
  it('recuerda cada escena una vez al día y olvida las que ya no esperan', () => {
    const t = toTurns({ escenas: [e(1), e(2, { dias_espera: 1 })] }), day = new Date(2026, 0, 5, 10), a = due(t, { 9: '2026-1-4' }, 3, day)
    expect(a.due.map((x) => x.id)).toEqual([1]); expect(Object.keys(a.told)).toEqual(['1'])
    expect(due(t, a.told, 3, day).due).toEqual([])
    expect(due(t, a.told, 3, new Date(2026, 0, 6)).due).toHaveLength(1)
  })
  it('junta todo en un aviso y respeta silencios y vista previa', () => {
    const l = [1, 2].map((id) => ({ id, title: `E${id}`, game: id, gameTitle: 'P', days: 3 }))
    expect(turnNotice(l, ALERTS)!.title).toBe('2 escenas esperan tu respuesta')
    expect(turnNotice(l, { ...ALERTS, games: [1] })!.open.scene).toBe(2)
    expect(turnNotice(l, { ...ALERTS, preview: false })!.body).not.toContain('E1')
    expect(turnNotice(l, { ...ALERTS, turns: { on: false, after: 3 } })).toBeNull()
  })
  it('en horas de silencio no da nada por recordado', async () => {
    const out: any[] = [], web = new FakeUmbria()
    const old = web.transport
    const sql = memorySql(), c = new Backend(sql, async (r) => r.path.includes('ultimos-movimientos') ? { status: 200, body: JSON.stringify({ escenas: [e(1)] }), headers: {} } : old(r), (e, p) => { if (e === 'turns') out.push(p) })
    c.user = { id: 5, name: 'Yo' } as any; c.db.setKv('owner', 5)
    const now = new Date(), hh = (d: number) => `${String((now.getHours() + d + 24) % 24).padStart(2, '0')}:00`
    c.setPref('alerts', { ...ALERTS, quiet: { on: true, from: hh(-1), to: hh(2) } })
    await c.refreshTurns()
    expect(out.at(-1).due).toEqual([]); expect(out.at(-1).turns).toHaveLength(1)
    c.setPref('alerts', ALERTS)
    await c.refreshTurns()
    expect(out.at(-1).due).toHaveLength(1)
    expect(c.db.kv(`get:${MOVES}`)).toBeTruthy()
  })
})

describe('enciclopedia', () => {
  it('reconoce nombres sin tildes, por palabras enteras y con preferencia por el más largo', () => {
    const m = matcher([{ id: 'a', name: 'Áldara', aliases: ['la Capitana'] }, { id: 'b', name: 'Áldara Voss', aliases: [] }, { id: 'c', name: 'a.b', aliases: ['no'] }])!
    const found = [...'aldara, Aldarado y ÁLDARA  VOSS con la capitana; axb a.b no'.matchAll(m.re)].map((x) => m.of(x[0]))
    expect(found).toEqual(['a', 'b', 'a', 'c'])
    expect(matcher([])).toBeNull()
  })
  it('un sinónimo apuntado manda sobre las sugerencias y los nombres abreviados, pero no sobre otro personaje', () => {
    const e = (id: string, name: string, ...aliases: string[]) => ({ id, name, aliases })
    const mine = e('1', 'Aldara', 'el  Vigía', 'Mauro')
    for (const l of [[mine, e('auto-vigia', 'El Vigía'), e('pj-2', 'Mauro Vega', 'Mauro')], [e('pj-2', 'Mauro Vega', 'Mauro'), e('auto-vigia', 'El Vigía'), mine]]) {
      const m = matcher(l)!
      expect(['El Vigía', 'mauro', 'Mauro Vega', 'aldara'].map(m.of)).toEqual(['1', '1', 'pj-2', '1'])
    }
    expect(matcher([mine, e('pj-3', 'Mauro')])!.of('Mauro')).toBeUndefined()
    expect(matcher([e('auto-a', 'Faro'), e('auto-b', 'Faro')])).toBeNull()
  })
  it('limpia lo que llega de fuera', () => {
    const x = cleanEntry({ name: ' N ', kind: 'raro', aliases: [1, ' x ', ''], refs: [{ msg: '4', scene: 2 }, {}], game: '3' })
    expect(x).toMatchObject({ name: 'N', kind: 'nota', aliases: ['x'], game: 3, refs: [{ msg: 4, scene: 2 }] })
  })
})

it('señala a quien aún no ha tirado y olvida a quien ya lo hizo', () => {
  const m = (id: number, pj: number, texto: string, x = {}) => ({ id, texto, notas: '', fecha: id, gm_only: false, emisor: { id_personaje: pj, nombre: `P${pj}` }, destinatarios: [], tiradas: [], ...x }) as any
  const to = [{ id: 1, nombre: 'Ana' }, { id: 2, nombre: 'Leo' }, { id: 8, nombre: 'Guardia' }]
  const r = missingRolls(7, [m(1, 0, 'Tirad percepción', { destinatarios: to }), m(2, 1, 'Miro', { tiradas: [{}] }), m(3, 2, 'Yo tiro la puerta')], new Set([1, 2]))
  expect(r).toHaveLength(1); expect(r[0]).toMatchObject({ msg: 1, names: ['Leo'] })
})

describe('cola de envíos', () => {
  const args = (html = '<p>Hola a todos</p>') => ({ game: 1, scene: 7, html, to: [] }) as any
  const posts = (w: FakeUmbria) => w.log.filter((l) => l === 'POST /partidas/api/mensaje').length
  it('sin conexión espera, y al volver sale una sola vez', async () => {
    const web = new FakeUmbria(), b = backend(web); web.add(3); web.fail = () => true
    b.putDraft({ key: 's7:m0', game: 1, scene: 7, msg: 0, title: 'T', data: { html: 'x' } })
    b.queue({ ...args(), draft: 's7:m0' }, 'Taberna')
    await vi.waitFor(() => expect(b.outbox()[0]).toMatchObject({ state: 'wait' }), 8000)
    await b.flush()
    expect(b.drafts()).toHaveLength(0); expect(b.outbox()).toHaveLength(1)
    web.fail = null
    await b.flush()
    expect(b.outbox()).toHaveLength(0); expect(web.msgs.filter((m) => m.texto.includes('Hola a todos'))).toHaveLength(1)
    b.stop()
  }, 20_000)
  it('si llegó pero la respuesta se perdió, no lo publica otra vez', async () => {
    const web = new FakeUmbria(); web.add(3)
    const now = Date.now(), t = web.transport
    let lost = true
    const c = new Backend(memorySql(), async (r) => { const x = await t(r); if (lost && r.path === '/partidas/api/mensaje') { lost = false; web.msgs.at(-1)!.id = Math.round(now / 1000) + 5; throw new Error('corte') } return x }, () => {})
    c.user = { id: 5, name: 'Yo' } as any; c.db.setKv('owner', 5)
    c.queue(args(), 'Taberna')
    await vi.waitFor(() => expect(c.outbox()[0]).toMatchObject({ state: 'wait', error: 'corte' }))
    await c.flush()
    expect(posts(web)).toBe(1); expect(c.outbox()).toHaveLength(0)
    c.stop()
  }, 20_000)
  it('lo programado no sale antes de su hora y se puede recuperar como borrador', async () => {
    const web = new FakeUmbria(), b = backend(web); web.add(1)
    b.queue(args(), 'Taberna', Date.now() + 3_600_000)
    await b.flush(); expect(posts(web)).toBe(0)
    b.unqueue(b.outbox()[0].id)
    expect(b.outbox()).toHaveLength(0); expect(b.draft('s7:m0')!.data.html).toContain('Hola'); b.stop()
  })
  it('un rechazo del servidor no se reintenta solo', async () => {
    const web = new FakeUmbria(), b = backend(web); web.add(1)
    b.queue({ ...args() }, 'T', Date.now() + 9e6); await b.flush()
    b.db.sql.run("update outbox set at=0, args=json_set(args, '$.from', 0, '$.scene', 7)")
    const t = web.transport; (b as any).raw = async (r: any) => (r.path === '/partidas/api/mensaje' ? { status: 403, body: '', headers: {} } : t(r))
    await b.flush(); expect(b.outbox()[0].state).toBe('error'); await b.flush(); expect(b.outbox()[0].state).toBe('error'); b.stop()
  })
  it('la cola de una cuenta no la ve otra', () => {
    const b = backend(); b.queue(args(), 'T', Date.now() + 9e6); b.db.setKv('owner', 6); expect(b.outbox()).toEqual([]); b.stop()
  })
})

describe('entre equipos', () => {
  const n = (id: string, updated: number, data: any = 'x', deleted = false): SyncItem => ({ type: 'note', id, updated, data, ...(deleted ? { deleted } : {}) })
  it('gana lo último y los borrados caducan', () => {
    expect(merge([n('1', 5)], [n('1', 4), n('2', 1), n('3', 9, null, true)]).map((x) => x.id)).toEqual(['2'])
    expect(merge([n('1', 5)], [n('1', 6, 'a'), n('1', 7, 'b')])[0].data).toBe('b')
    expect(merge([], [{ type: 'pref', id: 'x', updated: 1 } as any, null as any])).toEqual([])
    expect(prune([n('1', 0, null, true), n('2', 0)], 200 * 86_400_000).map((x) => x.id)).toEqual(['2'])
  })
  const device = (folderOwner = 5) => {
    const b = backend(); let cfg: SyncConfig | null = null
    const s = new Sync({ owner: () => folderOwner, items: () => b.syncItems(), apply: (l) => b.syncApply(l), load: () => cfg, save: (c) => { cfg = c }, changed: () => {} }, 3_600_000, 3_600_000)
    return { b, s, cfg: () => cfg }
  }
  it('lleva notas, borradores y fichas de un equipo a otro, cifrados, y también lo borrado', async () => {
    const f = dir(), one = device(), two = device(), pass = 'corcho lluvia faro'
    one.b.setPref('notes:1', 'el mayordomo miente'); one.b.putDraft({ key: 's7:m0', game: 1, scene: 7, msg: 0, title: 'T', data: { html: 'borrador' } })
    const e = one.b.putEntry({ name: 'Voss', game: 1 })
    const st = await one.s.enable(f, pass, 'Sobremesa')
    expect(JSON.stringify(st)).not.toContain(pass)
    const raw = readFileSync(join(f, readdirSync(f).find((x) => x.endsWith('.sync'))!)).toString('latin1')
    expect(raw).not.toContain('mayordomo'); expect(raw).not.toContain('Sobremesa')
    await expect(two.s.enable(f, 'otra contraseña', 'Portátil')).rejects.toThrow('no es la contraseña')
    await two.s.enable(f, pass, 'Portátil')
    expect(two.b.pref('notes:1')).toBe('el mayordomo miente'); expect(two.b.draft('s7:m0')!.data.html).toBe('borrador'); expect(two.b.wiki(1)[0].name).toBe('Voss')
    await new Promise((r) => setTimeout(r, 5))
    two.b.dropDraft('s7:m0'); two.b.dropEntry(e.id); two.b.setPref('notes:1', 'era la condesa')
    await two.s.run(); await one.s.run()
    expect(one.b.draft('s7:m0')).toBeNull(); expect(one.b.wiki(1)).toEqual([]); expect(one.b.pref('notes:1')).toBe('era la condesa')
    expect(one.s.state.others).toMatchObject([{ name: 'Portátil' }])
    // Sin cambios no se reescribe nada: si no, dos equipos se avisarían sin parar.
    await two.s.run(); const files = () => readdirSync(f).map((x) => readFileSync(join(f, x)).toString('hex')).join()
    const before = files(); await one.s.run(); await two.s.run(); expect(files()).toBe(before)
    await one.s.disable(); expect(readdirSync(f)).toHaveLength(1); await two.s.stop()
  }, 30_000)
  it('un archivo manipulado, de otra cuenta o una carpeta que falta no rompen nada', async () => {
    const f = dir(), one = device(), other = device(6), pass = 'corcho lluvia faro'
    await one.s.enable(f, pass, 'A')
    await expect(other.s.enable(f, pass, 'B')).rejects.toThrow('otra cuenta')
    writeFileSync(join(f, 'umbria-00000000-0000-4000-8000-000000000000.sync'), Buffer.from('UMBSYNC1' + 'x'.repeat(80)))
    await one.s.run(); expect(one.s.state.error).toContain('No se puede leer')
    rmSync(f, { recursive: true }); await one.s.run(); expect(one.s.state.error).toContain('No se encuentra la carpeta'); await one.s.stop()
  }, 30_000)
})

it('el zip se abre con una herramienta ajena y conserva nombres y contenido', async () => {
  const f = join(dir(), 'a.zip')
  writeFileSync(f, await zip([{ name: 'mimetype', data: 'application/epub+zip', store: true }, { name: 'OEBPS/ñ.txt', data: 'hola '.repeat(500) }]))
  expect(readFileSync(f).subarray(30, 58).toString()).toBe('mimetypeapplication/epub+zip')
  const out = execFileSync(process.platform === 'win32' ? 'python' : 'python3', ['-I', '-X', 'utf8', '-c', "import zipfile,sys;z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None;print(z.namelist()[1],len(z.read(z.namelist()[1])))", f], { env: { ...process.env, PYTHONIOENCODING: 'utf8' } }).toString().trim()
  expect(out).toBe('OEBPS/ñ.txt 2500')
})

it('las direcciones de la web llevan a su vista', () => {
  expect(route('/partidas/escena/7?message_id=1234')).toMatchObject({ kind: 'scene', scene: 7, message: 1234 })
  expect(route('https://www.comunidadumbria.com/partidas/mensaje/55')).toMatchObject({ kind: 'message', message: 55 })
  expect(route('/partidas/exportar/9/')).toMatchObject({ kind: 'export', game: 9 })
  expect(route('/partidas/escena/7?_web=1').kind).toBe('web')
})
