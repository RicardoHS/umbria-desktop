import { describe, expect, it, vi } from 'vitest'
import { game } from '../src/core/actions/game'

vi.stubGlobal('window', {})
const g = await import('../src/ui/lib/game')
const act = (k: string, ...a: any[]) => game.actions[k](...a)
const safe = (p: string) => game.get.some((r) => r.test(p))

describe('acciones de partida, personajes y fichas', () => {
  it('no guarda los datos básicos de otra partida ni reenvía el testigo', () => {
    expect(() => act('saveBasics', 7, [['partida_id', '8']])).toThrow()
    const r = act('saveBasics', 7, [['partida_id', '7'], ['csrfmiddlewaretoken', 'x'], ['titulo', 'A']], { name: 'p.png', type: 'image/png' }, new Uint8Array([1]))
    expect(r.form).toEqual([['partida_id', '7'], ['titulo', 'A']])
    expect(r.files!.map((f: any) => f.field)).toEqual(['imagen'])
  })
  it('valida identificadores y opciones cerradas', () => {
    expect(() => act('removeCharacter', 1, '2/../3')).toThrow()
    expect(() => act('addPerson', 1, 'Z', 2)).toThrow()
    expect(() => act('setPerson', 1, 2, 'J', 'borrar')).toThrow()
    expect(() => act('removeItems', 1, 2, [])).toThrow()
  })
  it('solo toca los jugadores asignados si se indican', () => {
    const d = { name: 'Ana', role: '', sheet: 610, visible: false, shared: true, groups: [3], image: '/static/a.png' }
    const r = act('saveCharacter', 5, 0, d), keys = r.form!.map(([k]: any) => k)
    expect(r.path).toBe('/partidas/nuevo-personaje')
    expect(keys).not.toContain('jugadores_actualizar')
    expect(r.form).toContainEqual(['visible', 'true']) // compartido implica visible
    const e = act('saveCharacter', 5, 9, { ...d, players: [] }, { round: true, border: 5, color: '#000000', crop: { x: 0, y: 0.1, ancho: 1, alto: 0.5 } }, { name: 'a.png', type: 'image/png' }, new Uint8Array([1]))
    expect(e.path).toBe('/personajes/9')
    expect(e.form).toContainEqual(['jugadores_actualizar', '1'])
    expect(e.form).toContainEqual(['avatar_recorte_ancho', '1.000000'])
    expect(e.form!.some(([k]: any) => k === 'imagen')).toBe(false)
  })
  it('las direcciones que modifican no se pueden usar como lectura', () => {
    for (const p of ['/partidas/borrar-partida/1', '/personajes/duplicar/1', '/partidas/api/borrar-grupo/1', '/partidas/set-participante/1/2/J/A', '/personajes/api/acciones-partida/1/2?accion=exportar_json', '/api/fichas/modelo/exportar/1']) expect(safe(p), p).toBe(false)
    for (const p of ['/partidas/configurar-partida/1?paso=basicos', '/api/fichas/modelo/listado?descripcion=&page=1', '/api/fichas/lista/destinos/1/2?partida=3', '/personajes/tiradas-personaje/4']) expect(safe(p), p).toBe(true)
  })
})

describe('formulario de la partida', () => {
  const c = (name: string, value = '', o: any = {}) => ({ name, value, type: 'text', checked: false, ...o })
  it('envía lo mismo que el navegador', () => {
    expect(g.toPairs([c('csrfmiddlewaretoken', 'x'), c('titulo', 'T'), c('privada', 'on', { type: 'checkbox' }), c('mayores18', 'on', { type: 'checkbox', checked: true }), c('imagen', '', { type: 'file' }), c('', 'z')])).toEqual([['titulo', 'T'], ['mayores18', 'on']])
  })
  it('cambia solo lo tocado y conserva el resto', () => {
    expect(g.mergePairs([['titulo', 'T'], ['privada', 'on'], ['nuevo', '1']], { titulo: 'U', privada: false, mayores18: true })).toEqual([['nuevo', '1'], ['titulo', 'U'], ['mayores18', 'on']])
  })
})

describe('fichas', () => {
  const group = { titulo: 'Equipo', tipo: 'L', codigo: 'eq', campos: [{ campo: 'objeto', etiqueta: 'Objeto', tipo: 'C' }, { campo: 'usos', etiqueta: 'Usos', tipo: 'X', valorMaximo: '{{tope}}' }, { campo: 'tope', etiqueta: 'Tope', tipo: 'N' }] }
  const items = [{ id: 2, valores: { objeto: 'Arco 10', usos: 1, tope: 4 } }, { id: 1, valores: { objeto: 'arco 9' } }]
  it('calcula máximos que dependen del propio objeto', () => { expect(g.itemMax(group, items[0], group.campos[1])).toBe(4); expect(g.itemMax(group, items[1], group.campos[1])).toBe(null) })
  it('ordena sin alterar la lista original', () => { expect(g.sortItems(items, 'alfabetico', group.campos[0]).map((x) => x.id)).toEqual([1, 2]); expect(g.sortItems(items, 'anadido').map((x) => x.id)).toEqual([1, 2]); expect(items[0].id).toBe(2) })
  it('exporta los valores que faltan como nulos', () => { expect(g.exportItems(group, items).elementos[1]).toEqual({ objeto: 'arco 9', usos: null, tope: null }) })
  it('distingue las tiradas de un campo, sus variantes y las de cada elemento', () => {
    const all = [{ disabled: true, motivo: '[F]' }, { campo: 90, motivo: 'Fuerza', texto_tirada: '1d20+10[]' }, { campo: '90_15', motivo: 'Fuerza. [Con ventaja]', texto_tirada: '2d20' }, { campo: '91_7', motivo: 'Daño', texto_tirada: '1d8' }, { campo: '91_70', motivo: 'Otro', texto_tirada: '1d6' }, { campo: 901, motivo: 'No', texto_tirada: '1d4' }]
    expect(g.rollsFor(all, 90).map((x) => x.formula)).toEqual(['1d20+10', '2d20'])
    expect(g.rollsFor(all, 91, 7)).toEqual([{ formula: '1d8', motivo: 'Daño' }])
  })
  it('mezcla los campos recalculados sin perder los demás', () => { expect(g.mergeFields({ a: { id: 1, valor: 1, maximo: 9 }, b: { valor: 2 } }, { a: { valor: 5 } })).toEqual({ a: { id: 1, valor: 5, maximo: 9 }, b: { valor: 2 } }) })
  it('un «no» y un texto con solo etiquetas cuentan como vacíos; una imagen no', () => { expect(g.isEmpty({ tipo: 'B' }, false)).toBe(true); expect(g.isEmpty({ tipo: 'T' }, '<p>&nbsp;</p>')).toBe(true); expect(g.isEmpty({ tipo: 'T' }, '<img src="a">')).toBe(false) })
})

describe('editor de modelos', () => {
  const model = () => ({ id: 3, descripcion: 'M', paginas: [{ id: 1, titulo: 'P', grupos: [{ id: 10, titulo: 'G', tipo: 'C', campos: [{ id: 100, etiqueta: 'Fuerza', campo: 'fuerza', tipo: 'N', tirada: '1d20+X', tiradaEditor: '1d20+{{fuerza}}' }, { id: 101, etiqueta: 'Doble', campo: 'doble', tipo: '=', formula: '{{ fuerza }}*2' }] }] }, { id: 2, titulo: 'Q', grupos: [{ id: 20, titulo: 'H', tipo: 'C', campos: [{ id: 200, etiqueta: 'Z', campo: 'z', tipo: 'C' }] }] }] })
  it('lo que cuelga de algo borrado no se repite', () => {
    const a = g.editable(model()), b = g.editable(model())
    b.paginas.splice(1, 1); b.paginas[0].grupos[0].campos.splice(1, 1)
    expect(g.removedFrom(a, b)).toEqual({ paginas: [2], grupos: [], campos: [101] })
  })
  it('numera posiciones, limpia opciones y edita la tirada con variables', () => {
    const m = g.editable(model())
    m.paginas[0].grupos[0].campos[0].opciones = [' a ', '', 'a']
    const { basics, paginas } = g.modelPayload(m)
    expect(basics).toMatchObject({ id: 3, fondoIntensidad: 65, eliminarFondo: false, mosaico: true })
    expect(paginas[1].posicion).toBe(2)
    expect(paginas[0].grupos[0].campos[0]).toMatchObject({ posicion: 1, tirada: '1d20+{{fuerza}}', opciones: ['a'] })
  })
  it('avisa de lo que dejaría de funcionar', () => {
    const m = g.editable(model())
    expect(g.usesOf(m, [m.paginas[0].grupos[0].campos[0]])).toEqual(['la fórmula de «Doble»'])
    m.paginas[0].grupos[0].campos[1].formula = ''
    expect(g.modelProblems(m)).toEqual(['Falta la fórmula de «Doble».'])
  })
  it('da variables libres y legibles', () => { expect(g.freeVariable('Punteria Mágica', [])).toBe('punteria-magica'); expect(g.freeVariable('Fuerza', ['fuerza', 'FUERZA_2'])).toBe('fuerza_3') })
  it('mueve sin salirse de la lista', () => { const l = [1, 2, 3]; expect(g.move(l, 0, -1)).toBe(false); g.move(l, 0, 1); expect(l).toEqual([2, 1, 3]) })
})

describe('avatar', () => {
  it('el recorte siempre cae dentro de la imagen', () => {
    const f = g.frame({ w: 400, h: 200, round: true, zoom: 1, x: 9999, y: 50 })
    expect(f.crop.x).toBe(0); expect(f.crop.ancho).toBeCloseTo(0.5); expect(f.crop.alto).toBeCloseTo(1)
    const z = g.frame({ w: 400, h: 200, round: false, zoom: 2, x: -9999, y: 0 })
    expect(z.crop.x + z.crop.ancho).toBeCloseTo(1); expect(z.crop.ancho).toBeCloseTo(0.5)
  })
})
