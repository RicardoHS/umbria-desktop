import { expect, it, vi } from 'vitest'
import { AREA_GET } from '../src/core/actions'
import { account } from '../src/core/actions/account'
import { Backend } from '../src/core/backend'
import type { Req } from '../src/core/types'
import { memorySql } from './helpers'
vi.stubGlobal('window', {})
// Sin DOM, DOMPurify no trae addHook y sanitize.ts lo llama al importarse.
vi.mock('dompurify', () => ({ default: { addHook: () => {}, sanitize: (h: string) => h } }))
const { blankTicket, cfEmail, days, isOn, parseSection, SECTIONS, size, ticketDraft, ticketFields, ticketsUrl, trail, tree } = await import('../src/ui/lib/account')

const a = account.actions, form = (r: Req) => Object.fromEntries(r.form ?? []), ok = (p: string) => AREA_GET.some((r) => r.test(p))

it('la pestaña abre la sección pedida, y una incidencia concreta', () => {
  expect(parseSection(undefined).k).toBe('panel')
  expect(parseSection('carne-umbriano').k).toBe('carne-umbriano')
  expect(parseSection('incidencias').k).toBe('tickets')
  expect(parseSection('tickets:915')).toEqual({ k: 'tickets', id: 915 })
  expect(parseSection('loquesea')).toEqual({ k: 'panel', id: 0 })
  expect(new Set(SECTIONS.map((s) => s.k)).size).toBe(SECTIONS.length)
})
it('solo se leen rutas que no modifican nada', () => {
  for (const p of ['/cuenta/get-config', '/usuarios/api/opiniones?pagina=2', '/usuarios/49968/opiniones?pagina=1', '/incidencias/api/915', ticketsUrl({ find: 'a&b', id: '', tipo: '', seccion: '', mostrar: 'abiertas', capataz: '0', grupo: 'incidencias', bloque: 'propias', pagina: 1 }), '/yogur/api/migraciones/activas']) expect(ok(p), p).toBe(true)
  for (const p of ['/usuarios/baja', '/usuarios/cerrar', '/incidencias/api/915/read', '/yogur/api/migraciones/borrar/3', '/yogur/api/migraciones/reservar/a/3', '/cuenta/set-config', '/usuarios/perfil/../cerrar']) expect(ok(p), p).toBe(false)
})
it('los identificadores no pueden cambiar el destino', () => {
  for (const f of [() => a.opinion('5/../../x', 'borrar'), () => a.ticketRead('1/x'), () => a.migrate('../borrar', 3), () => a.files('borrar', 0, { elementos: [{ id: 1, tipo: 'usuario' }] }), () => a.ticket(1, { accion: 'borrar' }), () => a.opinion(1, 'publicar'), () => a.config({}), () => a.config({ 'a:b': '1' }), () => a.newsSeen('ayer', [])]) expect(f).toThrow()
})
it('cada acción envía los campos de la web', () => {
  expect(form(a.config({ notifications: '0', panel_left: '1' }))).toEqual({ campos: '{"notifications":"0","panel_left":"1"}' })
  expect(form(a.show('partidas', true, 7))).toEqual({ tipo: 'partidas', accion: 'mostrar', id: 7 })
  expect(form(a.show('personajes', false))).toEqual({ tipo: 'personajes', accion: 'ocultar' })
  expect(a.files('mover', 3, { destino: 0, elementos: [{ id: 9, tipo: 'fichero' }] }).json).toEqual({ accion: 'mover', carpeta: 3, destino: 0, elementos: [{ id: 9, tipo: 'fichero' }] })
  expect(a.files('crear', 0, { titulo: 'Mapas', elementos: [] }).json).toEqual({ accion: 'crear', carpeta: 0, titulo: 'Mapas' })
  expect(a.ticketRead(5)).toEqual({ method: 'DELETE', path: '/incidencias/api/5/read' })
  expect(form(a.password('x', 'y', 'y'))).toEqual({ clave: 'x', new_password1: 'y', new_password2: 'y' })
  expect(a.upload('p.png', 'image/png', new Uint8Array(1)).form).toEqual([])
  expect(form(a.upload('p.png', 'image/png', new Uint8Array(1), 'Mapa'))).toEqual({ origen: 'portapapeles', titulo: 'Mapa' })
})
it('prioridad y responsable solo los envía la administración', () => {
  const d = { ...blankTicket(true), titulo: ' Fallo ', texto: '<p>x</p>' }
  expect(ticketFields(d, false, true)).toEqual({ accion: 'modificar', titulo: 'Fallo', texto: '<p>x</p>', seccion: 'NA', privada: 'false', tipo: 'T', ruta_origen: '', sugerencia: 'true' })
  expect(ticketFields({ ...d, prioridad: '99' }, true, false)).toMatchObject({ prioridad: '99', capataz_id: '0', sugerencia: 'false' })
  expect(ticketDraft({ titulo: 'T', prioridad_codigo: 0, seccion_codigo: 'MIG' })).toMatchObject({ sugerencia: true, seccion: 'MIG', capataz: '0' })
})
it('las preferencias que faltan cuentan como apagadas', () => {
  expect([isOn({ a: '1' }, 'a'), isOn({ a: '0' }, 'a'), isOn({}, 'a'), isOn({ a: true }, 'a')]).toEqual([true, false, false, true])
  expect(['15', ' 365 ', '0', '366', '1.5', '', undefined].map(days)).toEqual([15, 365, null, null, null, null, null])
})
it('el árbol de carpetas no se repite ni deja mover una carpeta dentro de sí misma', () => {
  const l = [{ id: 1, titulo: 'A', padre: null }, { id: 2, titulo: 'B', padre: 1 }, { id: 3, titulo: 'C', padre: 2 }, { id: 4, titulo: 'D', padre: 0 }]
  expect(tree(l).map((f) => [f.id, f.level])).toEqual([[0, 0], [1, 1], [2, 2], [3, 3], [4, 1]])
  expect(tree(l, [2]).map((f) => f.id)).toEqual([0, 1, 4])
  expect(trail(l, 3).map((f) => f.titulo)).toEqual(['Mis ficheros', 'A', 'B', 'C'])
  expect(tree([{ id: 5, titulo: 'X', padre: 6 }, { id: 6, titulo: 'Y', padre: 5 }]).length).toBe(1)
  expect(trail([{ id: 5, titulo: 'X', padre: 6 }, { id: 6, titulo: 'Y', padre: 5 }], 5).length).toBe(3)
})
it('tamaños y correos se leen bien', () => {
  expect(size(1536)).toBe('1,5 KB')
  const k = 0x14, hex = [k, ...[...'ana@example.com'].map((c) => c.charCodeAt(0) ^ k)].map((x) => x.toString(16).padStart(2, '0')).join('')
  expect(cfEmail(hex)).toBe('ana@example.com')
})
it('el motivo del servidor llega a la interfaz', async () => {
  const b = new Backend(memorySql(), async () => ({ status: 403, body: '{"error":"Necesitas un carné umbriano activo."}', headers: {} }), () => {})
  await expect(b.act('account.files', 'crear', 0, { titulo: 'x' })).rejects.toThrow('Necesitas un carné umbriano activo.')
  await expect(b.cached('/ficheros/api/gestor?carpeta=0')).rejects.toThrow('Necesitas un carné umbriano activo.')
})
