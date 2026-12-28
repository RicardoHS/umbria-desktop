import { expect, it, vi } from 'vitest'
import { AREA_GET } from '../src/core/actions'
import { read } from '../src/core/actions/read'
import { DOMParser } from './read-dom'
import * as H from './read-pages'
vi.stubGlobal('DOMParser', DOMParser)
const { age, day, gamePage, parse, rel, userPage, withQuery } = await import('../src/ui/lib/read')
const as = <K extends string>(p: any, k: K) => { expect(p.kind).toBe(k); return p }

it('un listado trae portada, extracto, autoría, filtros y páginas sin perder la búsqueda', () => {
  const p = as(parse(H.LIST, '/articulos?titulo=juego&pg=2'), 'list')
  expect(p.title).toBe('Artículos')
  expect(p.cards).toEqual([
    { title: 'La Lavandería', url: '/articulos/4004', image: '/static/user/4004.png', date: '14/10/2026', tags: ['Rol'], excerpt: 'Presentación del juego Todo es correcto ...', author: 'Aldara', note: '1 comentario' },
    { title: "'Regreso'", url: '/articulos/3986', image: '/static/user/3986.png', date: '03/04/2026', tags: [], excerpt: 'Hoy os traigo otra cosa', author: '', note: '' },
  ])
  expect(p.fields.map((f: any) => [f.name, f.label, f.value])).toEqual([['titulo', 'Título', 'juego'], ['usuario', 'Autor', '']])
  expect(p.pager).toEqual({ page: 2, pages: 0, prev: '/articulos?titulo=juego&pg=1', next: '/articulos?titulo=juego&pg=3' })
})
it('un artículo separa el texto, la autoría y los comentarios con sus respuestas', () => {
  const p = as(parse(H.ARTICLE, '/articulos/3986'), 'article')
  expect([p.title, p.author, p.tags, p.section.u, p.image]).toEqual(['Fabula - TTJRPG', 'Aldara', ['Juego de rol'], '/articulos', '/static/user/547429.png'])
  expect(p.html).toContain('<p style="text-align: center">Un juego <span>bonito</span></p>')
  expect(p.html).not.toMatch(/Volver|color|<p><\/p>/)
  expect(p.comments).toMatchObject({ forum: 4280, total: 2, canPost: true })
  const [t] = p.comments.threads
  expect(t).toMatchObject({ id: 29772, author: 'Bruno', date: '07/04/2024 14:14', title: '¿Qué es?', html: '<p>No lo tengo claro</p>', open: true, mine: false })
  expect(t.replies).toEqual([{ id: 55, author: 'Aldara', avatar: '/static/b.png', date: '09/04/2024 17:53', html: '<p>Un juego de rol</p>', mine: true }])
})
it('los reglamentos conservan filtro, orden y letra', () => {
  const p = as(parse(H.SYSTEMS, '/reglamentos/'), 'list')
  expect(p.cards[0]).toMatchObject({ title: '13th Age', url: '/reglamentos/detalle/350', image: '/static/350.jpg', note: '81 partidas' })
  expect(p.cards[0].excerpt).toContain('fantasía medieval')
  expect(p.pager).toEqual({ page: 1, pages: 38, prev: '', next: '/reglamentos/?filtro=todos&orden=titulo&page=2' })
  expect(p.fields.map((f: any) => [f.name, f.hidden])).toEqual([['q', false], ['filtro', true], ['orden', true]])
  expect(p.groups.map((g: any) => g.options.map((o: any) => [o.t, o.on]))).toEqual([[['Todos', true], ['Con partidas', false]], [['Título', true]], [['Todas', true], ['Ñ', false]]])
})
it('la ficha de un reglamento distingue partidas y modelos de ficha', () => {
  const p = as(parse(H.SYSTEM, '/reglamentos/detalle/350'), 'system')
  expect(p).toMatchObject({ title: '13th Age', html: '<p>De fantasía</p>', head: ['Partida', 'Inicio'], sheets: 0, extra: '', rows: [{ title: 'Alas', url: '/partidas/jugar/40431/', state: 'Suspendida', cells: ['01/06/2026'] }] })
  expect(p.pager).toMatchObject({ pages: 5, next: '/reglamentos/detalle/350?solapa=partidas&page=2' })
  expect(as(parse(H.SHEETS, '/reglamentos/detalle/350?solapa=fichas'), 'system')).toMatchObject({ sheets: 350, rows: [], extra: '' })
})
it('manuales, eventos y contacto', () => {
  expect(as(parse(H.MANUALS, '/reglamentos/online'), 'list').cards[0]).toMatchObject({ title: '24 horas', url: '/autorol/jugar/574', image: '/static/24.jpg' })
  expect(as(parse(H.EVENT, '/eventos/5'), 'event')).toMatchObject({ title: 'Desafío Mensual', date: 'Fecha inicio: 01/03/2019 00:01', html: '<p>Reglas</p>', news: [{ title: 'Enero 2021', date: '17/01/2021 20:18', html: '<ul><li>Una</li></ul>' }] })
  expect(as(parse(H.CONTACT, '/contacto'), 'contact')).toMatchObject({ question: '¿Cuál es la capital de España?', html: '<p>Si quieres hablar con nosotros</p>' })
})
it('si la web cambia, queda el contenido sin menús, formularios ni código', () => {
  expect(parse(H.UNKNOWN, '/articulos/1')).toEqual({ kind: 'raw', title: 'Algo nuevo', html: '<p>Texto</p>' })
  expect(parse('', '/noticias').kind).toBe('raw')
})
it('la ficha de partida dice qué se puede pedir o si ya se participa', () => {
  const p = gamePage(H.GAME_OPEN)
  expect(p).toMatchObject({ id: 100735, title: '¿Quiénes somos?', state: 'Abierta', image: '/static/p.jpg', leave: null, debate: 0, facts: [{ title: 'Actividad', rows: [['Comienzo', '28/06/2026']] }], texts: [{ title: 'Sinopsis', html: '<p>Un equipo de grabación</p>' }] })
  expect(p.ask).toMatchObject({ id: 100735, to: ['Aldara'], options: [{ type: 'plaza', subject: 'Pide «plaza»', html: '<p>Hola</p>', pending: false }, { type: 'vip', pending: true, reason: 'Ya tienes uno' }] })
  expect(gamePage(H.GAME_MINE)).toMatchObject({ ask: null, leave: { can: true, keeps: true, warns: true, max: 2000 }, debate: 100735 })
  expect(() => gamePage('<p>otra cosa</p>')).toThrow('ficha')
})
it('el perfil trae nivel, notas y lo que tiene que enseñar', () => {
  expect(userPage(H.USER)).toEqual({ name: 'Aldara', avatar: '/static/a.png', level: 'Don Frikilione', badge: '/static/7.png', points: '54.971 frikipuntos', card: true, notes: '<p>Hola</p>', mine: false, has: ['partidas', 'opiniones'] })
})
it('direcciones, fechas y duración de la copia', () => {
  expect(rel('?pg=2', '/noticias')).toBe('/noticias?pg=2')
  expect(rel('https://t.me/x')).toBe('https://t.me/x')
  expect(withQuery('/articulos?titulo=a&pg=3', { titulo: '', usuario: 'b' })).toBe('/articulos?pg=3&usuario=b')
  expect(day('14/10/2026')).toMatch(/^14 oct\.? 2026$/); expect(day('2026-10-14')).toBe(day('14/10/2026')); expect(day('hoy')).toBe('hoy')
  expect(age('/noticias?pg=2')).toBe(600_000); expect(age('/reglamentos/?q=a')).toBe(600_000); expect(age('/partidas/100001')).toBe(86_400_000)
  expect(age('/articulos/3986')).toBe(86_400_000); expect(age('/reglamentos/detalle/350?solapa=fichas')).toBe(86_400_000)
})
it('solo se leen las rutas de lectura', () => {
  const ok = (p: string) => AREA_GET.some((r) => r.test(p))
  for (const p of ['/noticias?pg=2', '/libros/4009', '/reglamentos/', '/reglamentos/%C3%91?q=', '/reglamentos/detalle/350?solapa=fichas', '/partidas/100001', '/partidas/yogur-a-40790-11370', '/usuarios/508/', '/usuarios/508/elementos?tipo=partidas&pagina=2', '/red-social/pagina/4280/2']) expect(ok(p), p).toBe(true)
  for (const p of ['/red-social/borrar-respuesta/1', '/red-social/api/publicacion/borrar/1', '/red-social/cerrar-publicacion/1', '/partidas/abandonar/1', '/usuarios/cerrar', '/noticias/1/borrar', '/reglamentos/borrar/1']) expect(ok(p), p).toBe(false)
})
it('cada acción construye una sola petición y no admite identificadores raros', () => {
  const a = read.actions
  expect(a.comment(4280, 'Hola', '<p>x</p>')).toEqual({ method: 'POST', path: '/red-social/publicar', form: [['foro_id', 4280], ['titulo', 'Hola'], ['texto', '<p>x</p>']] })
  expect(a.reply(1, 2, 'x').form).toEqual([['foro_id', 1], ['publicacion_id', 2], ['respuesta_id', 0], ['texto', 'x']])
  expect(a.ask(100735, 'plaza', 'A', 'B')).toEqual({ method: 'POST', path: '/partidas/pedir/100735', form: [['tipo', 'plaza'], ['asunto', 'A'], ['texto', 'B']] })
  expect(a.leave(1, 'motivo', true).form).toEqual([['motivo', 'motivo'], ['no_reclutar', '1']])
  expect(a.allow(1).form).toEqual([]); expect(a.allow(1, 5).form).toEqual([['usuario_id', 5]])
  expect(a.editOpinion(3, 'x').form).toEqual([['accion', 'editar'], ['texto', 'x']])
  expect(() => a.dropComment('1/../2')).toThrow('Identificador')
  expect(a.contact({ email: 'a@b.c', asunto: 'x', texto: 'y', antispam: 'z', otro: 1 }).form!.map((f: any) => f[0])).toEqual(['email', 'asunto', 'texto', 'antispam'])
})
