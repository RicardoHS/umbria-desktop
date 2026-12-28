import { afterEach, expect, it, vi } from 'vitest'
import { autorol } from '../src/core/actions/autorol'
import { blank, boxes, flatten, height, inside, shift } from '../src/ui/lib/autorolFrames'
import { layout, NODE } from '../src/ui/lib/autorolGraph'
vi.stubGlobal('window', { desktop: { on: () => () => {} }, addEventListener: () => {} })
vi.mock('../src/ui/lib/sanitize', () => ({ abs: (u: string) => u ?? '', text: (h: string) => h, clean: (h: string) => h }))
const { autosave, filterScenes, listUrl, mergeSaved, noFind } = await import('../src/ui/lib/autorol')
afterEach(() => { vi.useRealTimers() })

const A = autorol.actions as any, form = (r: any) => Object.fromEntries(r.form)
const scene = (id: number, x: any = {}) => ({ id, titulo: `Escena ${id}`, codigo: String(id), estado: 'E', tipo: 'N', cap: null, tags: [], marcador: null, seccion: 0, control: false, ...x })
const link = (id: number, a: number, b: number | null) => ({ id, a, b, texto: '' })

it('las lecturas permitidas no dejan pasar rutas que cambian algo', () => {
  const ok = (p: string) => autorol.get!.some((r) => r.test(p))
  for (const p of ['/autorol/detalle/12', '/autorol/certamen', '/autorol/api/escena/load/5', '/autorol/api/escena/autografos/5', '/autorol/api/exportar/json/5?escenariosExportar=%5B1%5D']) expect(ok(p), p).toBe(true)
  for (const p of ['/autorol/api/historia/jugar/5/0', '/autorol/api/enlace/seguir/1/2', '/autorol/api/escena/borrar', '/autorol/api/escena/load/5/../../x', '/autorol/api/historia/borrar']) expect(ok(p), p).toBe(false)
})
it('jugar distingue continuar sin repetir efectos, reiniciar y saltar a una escena', () => {
  expect(A.play(7, { quiet: true }).path).toBe('/autorol/api/historia/jugar/7/0?tamano=&autorol=4&ci=1')
  expect(A.play(7, { restart: true }).path).toBe('/autorol/api/historia/jugar/7/0?tamano=&autorol=4&reiniciar=1')
  expect(A.play(7, { scene: 9 }).path).toBe('/autorol/api/historia/jugar/7/9?tamano=&autorol=4&escenaId=9')
  expect(() => A.play('7/../x')).toThrow()
})
it('las casillas de la historia solo viajan marcadas y nunca se manda un color o estado inventado', () => {
  const f = form(A.saveStory(7, { titulo: 'T', estado: 'E', librojuego: true, multijugador: false }))
  expect(f).toMatchObject({ historiaId: 7, titulo: 'T', librojuego: '1' })
  expect('multijugador' in f || 'css' in f).toBe(false)
  expect(() => A.setState([1], 'D')).toThrow()
  expect(() => A.mark(1, 'rosa', false)).toThrow()
  expect(form(A.removeScenes([1, 2])).ids).toBe('[1,2]')
  expect(() => A.saveControl('COND', 0, {}, '=', 'llave', 1)).toThrow()
})
it('el listado separa destacadas, propias y módulos', () => {
  const q = (o: any) => new URL(listUrl({ tab: 'all', q: '', author: '', tag: '', order: 'F-', page: 1, ...o }), 'https://x').searchParams
  expect(q({ tab: 'top' }).get('etiquetas')).toBe('["autorol-destacada"]')
  expect(q({ tab: 'mine' }).get('propias')).toBe('1')
  expect(q({ q: ' faro ' }).get('busqueda')).toBe('faro')
  expect(q({}).get('modulo')).toBe('N')
})

const apart = (g: ReturnType<typeof layout>) => { const n = [...g.nodes.values()]; for (let i = 0; i < n.length; i++) for (let j = i + 1; j < n.length; j++) if (Math.abs(n[i].x - n[j].x) < NODE.w && Math.abs(n[i].y - n[j].y) < NODE.h) return false; return true }
it('el esquema avanza en una dirección y marca los enlaces que vuelven atrás', () => {
  const g = layout([1, 2, 3, 4].map((i) => scene(i)), [link(1, 1, 2), link(2, 2, 3), link(3, 1, 3), link(4, 3, 1), link(5, 3, null), link(6, 2, 2)], [1])
  const y = (i: number) => g.nodes.get(i)!.y
  expect(y(1) < y(2) && y(2) < y(3)).toBe(true)
  expect(g.edges.find((e) => e.id === 4)!.back).toBe(true)
  expect(g.edges.filter((e) => [1, 2, 3].includes(e.id)).some((e) => e.back)).toBe(false)
  expect(g.nodes.size).toBe(4); expect(apart(g)).toBe(true)
  const h = layout([1, 2].map((i) => scene(i)), [link(1, 1, 2)], [1], 'LR')
  expect(h.nodes.get(1)!.x).toBeLessThan(h.nodes.get(2)!.x)
  expect(layout([], [], []).nodes.size).toBe(0)
})
it('el esquema coloca 300 escenas sin solaparlas y deprisa, y aguanta una historia muy larga', () => {
  let r = 7
  const rnd = (n: number) => (r = (r * 1103515245 + 12345) % 2147483648) % n
  const l = Array.from({ length: 300 }, (_, i) => scene(i + 1)), e = Array.from({ length: 520 }, (_, i) => { const a = 1 + rnd(300); return link(i + 1, a, rnd(12) ? Math.min(300, a + 1 + rnd(9)) : 1 + rnd(300)) })
  const t = performance.now(), g = layout(l, e, [1])
  expect(performance.now() - t).toBeLessThan(1500)
  expect(g.nodes.size).toBe(300); expect(apart(g)).toBe(true)
  expect([...g.nodes.values()].every((n) => Number.isFinite(n.x) && Number.isFinite(n.y))).toBe(true)
  expect(layout(Array.from({ length: 2000 }, (_, i) => scene(i + 1)), Array.from({ length: 1999 }, (_, i) => link(i + 1, i + 1, i + 2)), [1]).nodes.size).toBe(2000)
})

it('el guardado automático nunca envía dos veces a la vez y recoge lo escrito entretanto', async () => {
  vi.useFakeTimers()
  let live = 0, most = 0, calls = 0
  const a = autosave(async () => { calls++; most = Math.max(most, ++live); await new Promise((r) => setTimeout(r, 500)); live-- }, 1000)
  a.touch(); await vi.advanceTimersByTimeAsync(600); a.touch()
  await vi.advanceTimersByTimeAsync(900); expect(calls).toBe(0)
  await vi.advanceTimersByTimeAsync(200); expect(calls).toBe(1)
  a.touch(); expect(a.s.state).toBe('saving')
  await vi.advanceTimersByTimeAsync(3000)
  expect([calls, most, a.s.state]).toEqual([2, 1, 'saved'])
})
it('si falla el guardado el cambio sigue pendiente, se dice por qué y se reintenta', async () => {
  vi.useFakeTimers()
  let bad = true
  const a = autosave(async () => { if (bad) throw new Error('Sin conexión') }, 1000)
  a.touch(); await vi.advanceTimersByTimeAsync(1100)
  expect(a.s).toMatchObject({ state: 'error', error: 'Sin conexión' })
  expect(await a.flush()).toBe(false)
  bad = false; await vi.advanceTimersByTimeAsync(65_000)
  expect(a.s.state).toBe('saved')
})
it('la respuesta de la web no pisa lo que se ha seguido escribiendo', () => {
  const base = (texto: string, titulo: string, id: number, enlaces: any[] = []) => ({ id: 5, titulo, codigo: '1', textos: [{ id, texto, enlaces, condiciones: [], consecuencias: [] }] }) as any
  const sent = base('Hola', 'Uno', 0), local = base('Hola y más', 'Uno bis', 0, [{ id: 0, texto: 'a medias' }]), back = base('Hola', 'Uno', 88, [{ id: 3, texto: 'x' }])
  back.codigo = '0001'; back.origenes = []
  mergeSaved(local, sent, back)
  expect(local).toMatchObject({ titulo: 'Uno bis', codigo: '0001' })
  expect(local.textos[0]).toMatchObject({ id: 88, texto: 'Hola y más' })
  expect(local.textos[0].enlaces.map((l: any) => l.id)).toEqual([3, 0])
})
it('los filtros encuentran escenas huérfanas y callejones sin final', () => {
  const g: any = { inicio: [1], escenas: [scene(1), scene(2, { estado: 'L', cap: 4 }), scene(3, { tipo: 'F' }), scene(4, { titulo: 'El Faro', tags: [8] })], enlaces: [link(1, 1, 2), link(2, 1, 3)] }
  const fold = (s: string) => s.toLowerCase(), f = (o: any) => filterScenes(g, { ...noFind(), ...o }, fold).map((e) => e.id)
  expect(f({})).toEqual([1, 2, 3, 4]); expect(f({ only: 'in' })).toEqual([4]); expect(f({ only: 'out' })).toEqual([2, 4])
  expect(f({ q: 'faro' })).toEqual([4]); expect(f({ cap: '4' })).toEqual([2]); expect(f({ cap: '0' })).toEqual([1, 3, 4]); expect(f({ tag: '8' })).toEqual([4]); expect(f({ state: 'L' })).toEqual([2])
})
it('los marcos se ordenan por pantalla, no caben dentro de sí mismos y entienden el alto', () => {
  const a = { ...blank('a', 1), id: 1 }, b = { ...blank('b', 2), id: 2 }, c = { ...blank('c', 1), id: 3, contenedor: 1 }, l: any[] = [a, b, c]
  shift(l, b, -1, 'MovilVertical')
  expect(inside(l, '', 'MovilVertical').map((f) => f.id)).toEqual([2, 1]); expect(inside(l, '', 'ordenador').map((f) => f.id)).toEqual([1, 2])
  expect(boxes(l, a).map((f) => f.id)).toEqual([2])
  expect(['auto', '50', '300px', '40vh', 'alto'].map(height)).toEqual(['0', '50%', '300px', '40%', null])
  expect(flatten([{ id: 1, contenidos: [{ id: 2, contenidos: [] }] }])).toEqual([{ id: 1 }, { id: 2 }])
})
