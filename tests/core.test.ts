import { beforeEach, describe, expect, it } from 'vitest'
import { Backend } from '../src/core/backend'
import { ftsQuery } from '../src/core/db'
import { parseScenes, plain } from '../src/core/html'
import { readMeta, stripMeta, writeMeta } from '../src/core/meta'
import { FakeUmbria, memorySql } from './helpers'

let web: FakeUmbria, be: Backend, events: [string, any][]
/** La aplicación se cierra y se abre: mismos datos, red nueva. */
const restart = (old: Backend) => { const b = new Backend(old.db.sql, web.transport, (e, p) => events.push([e, p])); b.net.limits.gap = 0; return b }
beforeEach(() => {
  web = new FakeUmbria(); events = []
  be = new Backend(memorySql(), web.transport, (e, p) => events.push([e, p])); be.net.limits.gap = 0; be.net.limits.burst = 1e6
})

describe('metadatos en el servidor', () => {
  it('sobreviven a ida y vuelta con acentos y llaves, y no se acumulan', () => {
    const m = { chapter: 'Acto I: «Ñandú»', date: '3 de marzo {1625}', at: 12.5, color: '#aa33ff', tags: ['noche'], summary: 'Fin --> no' }
    const once = writeMeta('<p>Hola</p>', m)
    expect(readMeta(once)).toEqual(m)
    expect(stripMeta(writeMeta(once, { chapter: 'II' }))).toBe('<p>Hola</p>')
    expect(readMeta(writeMeta(once, { chapter: 'II' }))).toEqual({ chapter: 'II' })
    expect(writeMeta(once, {})).toBe('<p>Hola</p>')
  })
  it('descartan datos manipulados por otro usuario', () => {
    const evil = `<!--umbria-desktop:v1:${btoa(JSON.stringify({ color: 'red;background:url(x)', at: 'x', tags: 'no', chapter: { a: 1 } }))}-->`
    expect(readMeta(evil)).toEqual({})
    expect(readMeta('<!--umbria-desktop:v1:%%%-->')).toEqual({})
    expect(readMeta('<!--umbria-desktop:v1:AAAA-->')).toEqual({})
  })
  it('guardar metadatos conserva todos los permisos de la escena', async () => {
    await be.saveScene(1, 7, {}, { chapter: 'Uno' })
    const all = (k: string) => web.saved.filter(([x]) => x === k).map(([, v]) => v)
    expect(all('pueden_leer')).toEqual([5, 6]); expect(all('pueden_escribir')).toEqual([5]); expect(all('posicion')).toEqual([3])
    expect(all('acepta_vips')).toEqual(['1']); expect(readMeta(String(all('texto_escena')[0]))).toEqual({ chapter: 'Uno' })
  })
})

describe('escenas', () => {
  it('lee descripción con divs anidados y metadatos', () => {
    const d = writeMeta('<div>A<div>B</div></div>', { chapter: 'X' })
    const html = [1, 2].map((i) => `<div class="scene scene-type-f" data-id="${i}">\n<h2><a\n href="/partidas/escena/${i}/">T &amp; ${i}</a></h2><button data-scene="${i}"></button>\n<div class="scene__description">\n ${d}\n </div>\n </div>\n`).join('')
    const s = parseScenes(html, 9)
    expect(s.map((x) => [x.id, x.title, x.kind, x.canEdit])).toEqual([[1, 'T & 1', 'F', true], [2, 'T & 2', 'F', true]])
    expect(s[0].desc).toBe('<div>A<div>B</div></div>'); expect(s[1].meta).toEqual({ chapter: 'X' })
  })
  it('no vacía la caché si la web cambia su HTML', async () => {
    await be.scenes(1)
    const t = web.transport; (be as any).transport = async (r: any) => (r.path.includes('refresh-escenas') ? { status: 200, body: '<main>rediseño</main>', headers: {} } : t(r))
    expect((await be.scenes(1, true)).length).toBe(1)
  })
})

describe('sincronización', () => {
  it('copiar en segundo plano no marca como leído', async () => {
    web.add(45); web.add(5, true)
    await be.syncScene(7)
    expect(web.unread()).toBe(5)
    expect(be.db.sql.get('select count(*) n from marks').n).toBe(0)
  })
  it('lo no leído repartido en varias páginas se restaura desde el primero', async () => {
    web.add(15); web.add(30, true)
    await be.syncScene(7)
    expect(web.unread()).toBe(30)
    expect(be.db.stats().messages).toBe(45)
  })
  it('si se cae a medias, la marca se restaura al arrancar', async () => {
    web.add(10); web.add(3, true)
    web.fail = (r) => r.path.includes('set-marcador')
    await be.syncScene(7)
    expect(web.unread()).toBe(0)
    web.fail = null
    be = restart(be); await be.start(); await new Promise((r) => setTimeout(r, 30)); be.stop()
    expect(web.unread()).toBe(3)
  })
  it('abrir de verdad sí marca como leído y gana a la copia en curso', async () => {
    web.add(5); web.add(2, true)
    await be.openPage(7)
    expect(web.unread()).toBe(0)
  })
  it('leer mientras se copia: ni se deshace la lectura ni se pierde qué era nuevo', async () => {
    // El usuario abre la escena en cada punto posible de la copia.
    for (const at of ['mensajes', 'set-marcador']) for (const late of [false, true]) {
      const web = new FakeUmbria()
      let hook = web.transport
      const be = new Backend(memorySql(), (r) => hook(r), () => {}); be.net.limits.gap = 0
      web.add(5); web.add(2, true); await be.refreshNews()
      const real = web.transport
      let opened: any
      hook = async (r) => {
        if (opened || !r.bg || !r.path.includes(at)) return real(r)
        const x = late ? await real(r) : null
        // La misma lectura se comparte con la copia, así que esperarla aquí sería esperarse a sí misma.
        opened = be.openPage(7)
        if (at !== 'mensajes') await opened
        return x ?? real(r)
      }
      await be.syncScene(7); opened = await opened
      expect([at, late, web.unread()]).toEqual([at, late, 0])
      expect(be.games()[0].unread).toBe(0)
      if (at === 'mensajes' || !late) expect(opened.messages.filter((m: any) => !m.leido).length).toBe(2)
    }
  })
  it('un mismo mensaje no avisa dos veces aunque el contador baje y suba', async () => {
    web.add(2); await be.refreshNews(); web.add(1, true); await be.refreshNews()
    const from = web.unreadFrom
    web.unreadFrom = Infinity; await be.refreshNews(); web.unreadFrom = from; await be.refreshNews()
    expect(events.filter(([e]) => e === 'arrived').length).toBe(1)
    web.add(1); await be.refreshNews()
    expect(events.filter(([e]) => e === 'arrived').length).toBe(2)
  })
  it('detecta ediciones y borrados', async () => {
    web.add(50); await be.syncScene(7, 1, true)
    expect(be.db.stats().messages).toBe(50)
    web.msgs.splice(5, 1); web.msgs.at(-1)!.texto = '<p>corregido</p>'
    await be.syncScene(7)
    expect(be.db.stats().messages).toBe(49)
    expect(be.search({ q: 'corregido' }).hits.length).toBe(1)
  })
  it('sin red se sigue leyendo lo guardado', async () => {
    web.add(3); await be.openPage(7); web.fail = () => true
    expect(be.cachedPage(7)!.messages.length).toBe(3)
    await expect(be.openPage(7)).rejects.toThrow()
  })
  it('avisa solo de lo nuevo, y no en el primer arranque', async () => {
    web.add(1); web.add(2, true); await be.refreshNews()
    expect(events.some(([e]) => e === 'arrived')).toBe(false)
    web.add(1); await be.refreshNews()
    expect(events.filter(([e]) => e === 'arrived').length).toBe(1)
  })
})

describe('borradores', () => {
  const d = { key: 'k', game: 1, scene: 7, msg: 0, title: 't', data: { html: 'texto largo' } }
  it('se conservan si falla el envío y se archivan si sale bien', async () => {
    web.add(1); be.putDraft(d)
    const args = { game: 1, scene: 7, html: 'texto largo', from: 1, to: [], draft: 'k' }
    web.fail = (r) => r.path.endsWith('/api/mensaje')
    await expect(be.send(args)).rejects.toThrow(); expect(be.draft('k')).toBeTruthy()
    web.fail = null; await be.send(args)
    expect(be.draft('k')).toBeNull(); expect(be.draftVersions('k')[0].data.html).toBe('texto largo')
  })
  it('vaciar la caché no los borra', () => { be.putDraft(d); be.db.clearCache(); expect(be.drafts().length).toBe(1) })
})

describe('búsqueda y seguridad', () => {
  it('ignora acentos, busca por prefijo y frase, y no se rompe con símbolos', async () => {
    web.add(1); web.msgs[0].texto = '<p>El coraz&oacute;n del <b>drag</b>ón</p>'
    await be.openPage(7)
    for (const q of ['corazon', 'CORAZ', 'dragon', '"corazón del"']) expect(be.search({ q }).hits.length, q).toBe(1)
    for (const q of ['"', '* OR', 'a" OR "b', '-', '((']) expect(() => be.search({ q })).not.toThrow()
    expect(ftsQuery('taberna "la noche"')).toBe('"taberna"* "la noche"')
  })
  it('rechaza los GET que modifican datos', async () => {
    for (const p of ['/partidas/borrar-escena/7', '/partidas/set-marcador/7', '/partidas/set-participante/1/2/D/B', '/partidas/api/borrar-grupo/3', '/personajes/duplicar/1', '/usuarios/cerrar'])
      await expect(be.cached(p), p).rejects.toThrow('no permitida')
    expect(web.log).toEqual([])
  })
  it('texto plano', () => expect(plain('<p>a</p><p>b&nbsp;c</p><!--x--><script>z</script>')).toBe('a b c'))
})

describe('cuentas', () => {
  it('cada cuenta ve solo sus borradores y pestañas', () => {
    const be = new Backend(memorySql(), async () => ({ status: 200, body: '{}', headers: {} }), () => {})
    be.db.setKv('owner', 1)
    be.putDraft({ key: 'k', game: 1, scene: 1, msg: 0, title: 't', data: { html: 'uno' } as any })
    be.setPref('tabs', [1]); be.setPref('theme', 'dark')
    be.db.setKv('owner', 2)
    expect(be.drafts()).toEqual([]); expect(be.pref('tabs')).toBeNull(); expect(be.pref('theme')).toBe('dark')
    be.db.setKv('owner', 1)
    expect(be.draft('k')?.data.html).toBe('uno'); expect(be.pref('tabs')).toEqual([1])
  })
})

it('dirección escribe sin personaje: la web rechaza el 0', async () => {
  web.add(1)
  expect(await be.send({ game: 1, scene: 7, html: '<p>x</p>', from: 0, to: [] })).toBe(102)
})

it('si la web rechaza una imagen, se explica el motivo que da', async () => {
  const b = new Backend(memorySql(), async () => ({ status: 200, body: '{"message":"Se requiere carné umbriano","error":true}', headers: {} }), () => {})
  await expect(b.upload('a.png', 'image/png', new Uint8Array(1))).rejects.toThrow('carné umbriano')
})
