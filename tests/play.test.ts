import { describe, expect, it } from 'vitest'
import { play } from '../src/core/actions/play'
import { content, folders, nextTrack, rootId, rows, youtubeId } from '../src/ui/lib/play-annex'
import { CARDS, initCard, life, lifeEdit, stateSpan } from '../src/ui/lib/play-combat'
import { formula, MODS, parse, PRESETS, problem, sample, served, split } from '../src/ui/lib/play-dice'

const A = play.actions, F = (r: any) => Object.fromEntries(r.form)
const allowed = (p: string) => play.get.some((r) => r.test(p))

describe('peticiones', () => {
  it('solo admite identificadores en las rutas', () => {
    for (const bad of ['1/../2', '-1', 'x', '1?a=1', 1.5]) for (const f of [A.addTurn, A.delDeck, A.delItem, A.delCard, A.vote]) expect(() => f(bad, [])).toThrow()
    expect(() => A.pile(1, 'borrar')).toThrow()
    expect(() => A.orderAnnex('item', 1, 'otro:2', 'antes')).toThrow()
    expect(A.pile(7, 'reciclar').path).toBe('/mazos/api/mazo/7/reciclar')
  })
  it('las lecturas permitidas están ancladas y no incluyen nada que modifique', () => {
    for (const p of ['/combates/get-combatientes/5?biblioteca=true&turno=2', '/encuestas/9', '/mazos/api/mazo/3/permisos', '/info/ppal/1?vista=indice', '/info/item/2?vista=lista', '/musica/api/partida/1/biblioteca']) expect(allowed(p)).toBe(true)
    for (const p of ['/combates/get-combatientes/5?biblioteca=true&turno=2&x=1', '/encuestas/9/borrar', '/mazos/api/baraja/3/borrar', '/info/item/2?accion=del_item', '/info/ppal/1?vista=indice&accion=x', '/x/encuestas/9', '/musica/api/pista/1/audio']) expect(allowed(p)).toBe(false)
  })
  it('combate', () => {
    expect(F(A.newCombat(1, 'Ambush', 3, { pcs: true }))).toEqual({ titulo: 'Ambush', iniciativa_fija: 'false', personajes: 'true', escena_id: 3 })
    expect(F(A.setState(5, 2, { id: 9, source: 41, name: 'x', turns: 3 }))).toMatchObject({ accion_id: 5, estado_id: 9, estado_origen_id: 41, descripcion: '', duracion: 3 })
    expect(F(A.setState(5, 2, { name: 'Ciego' }))).toMatchObject({ estado_origen_id: 0, descripcion: 'Ciego' })
    const d = JSON.parse(F(A.addFighters(1, 2, [{ id: 'grupo' }, { id: 'grupo:4' }, { id: 7, count: 500, min: 2, max: 5 }])).datos)
    expect(d.combatientes.map((x: any) => x.personajeId)).toEqual(['grupo', 'grupo:4', 7])
    expect(d.combatientes[2].cantidad).toBe(100)
    expect(() => A.addFighters(1, 2, [{ id: 'grupo:4 or 1' }])).toThrow()
    expect(JSON.parse(F(A.saveGroups(1, [{ id: 0, name: 'Lobos', members: [{ id: 3, order: 1 }] }], [4])).datos)).toEqual({ grupos: [{ id: 0, descripcion: 'Lobos', miembros: [{ accion_id: 3, numero: 1 }] }], sueltos: [4] })
  })
  it('mazos: a la mano, a los descartes y desde la mano', () => {
    expect(F(A.moveCards(1, { from: 'mazo', to: 'mano', count: 2, hand: 'p15' }))).toEqual({ origen: 'mazo', destino: 'mano', cantidad: 2, seleccion: 'arriba', posicion: 'ultima', mano: 'p15' })
    expect(F(A.moveCards(1, { from: 'mazo', to: 'descartes', count: 1 }))).toEqual({ origen: 'mazo', destino: 'descartes', cantidad: 1, seleccion: 'arriba' })
    expect(F(A.moveCards(1, { from: 'mano', to: 'mazo', card: 54, fromHand: '9', where: 'azar' }))).toEqual({ origen: 'mano', destino: 'mazo', carta_id: 54, mano_origen: '9', posicion: 'azar' })
  })
  it('los ficheros van en su campo y solo si son binarios', () => {
    const u = new Uint8Array([1, 2]), r = A.saveCard({ deck: 4, name: 'As', texts: [], frontFile: { name: 'a.png', type: 'image/png' } }, undefined, u)
    expect(r.files).toEqual([{ field: 'frontal', name: 'a.png', type: 'image/png', data: u }])
    expect(F(r)).toMatchObject({ baraja_id: 4, nombre: 'As', textos: '[]' })
    expect(A.addCards(4, [{ name: 'a' }, { name: 'b' }], u, u).files!.map((f) => [f.field, f.name])).toEqual([['frontales', 'a'], ['frontales', 'b']])
    expect(A.saveDeck({ title: 'x' }).files).toBeUndefined()
  })
  it('anexos: cada tipo en su campo, y la nota de dirección solo si se manda', () => {
    expect(F(A.newItem(2, { type: 'F', title: 'Web', value: 'https://a' }))).toEqual({ accion: 'nuevo_item', titulo: 'Web', enlace_url: 'https://a' })
    expect(F(A.saveItem(3, { type: 'T', title: 'a', value: '<p>b</p>', director: '', revision: 2 }))).toEqual({ accion: 'set_item', item_id: 3, revision: '2', titulo: 'a', texto_director: '', texto: '<p>b</p>' })
    expect(() => A.newItem(2, { type: 'Z', value: '' })).toThrow()
  })
})

describe('combate', () => {
  it('lee valores y sumas de vida', () => {
    expect(['7', '+3', '-2', '−2', ' 0 ', 'x', '', '1.5'].map((s) => lifeEdit(s, 5))).toEqual([7, 8, 3, 3, 0, null, null, null])
    expect(life(5, 10, 'now', 12)).toEqual({ now: 12, max: 12 })
    expect(life(9, 10, 'max', 6)).toEqual({ now: 6, max: 6 })
  })
  it('cuenta los turnos de un estado', () => {
    expect(stateSpan({ turno_inicial: 2, turno_final: 4 }, 3)).toBe('2/3')
    expect(stateSpan({ turno_inicial: 2, turno_final: 4 }, 9)).toBe('3/3')
    expect(stateSpan({ turno_inicial: 2, turno_final: null }, 3)).toBe('')
  })
  it('54 cartas con valores distintos', () => {
    expect(new Set(CARDS.map((c) => c.value)).size).toBe(54)
    expect(initCard({ descripcion: '<img src="/static/barajas/imgs/picas_as.png">', numero: '1630' })?.name).toBe('A♠')
    expect(initCard({ descripcion: 'INI 1630', numero: 1630 })).toBeUndefined()
  })
})

describe('dados', () => {
  it('lo que se lee se vuelve a escribir igual', () => {
    for (const f of ['1d20', '2d6+1d8+3', '1d20-2', '2d20[ord+,des1-]', '1d20+5[>=15,dif]', '5d10[con>=8,exp]', '4d{-1|0|1}', '1d6,1d8[gua+]', '4d6[pos1>=4,dup--]', '3 cartas', 'carta', '{{FUERZA}}+1d6', '1d20+{{agi.total}}', '1d100[<=45]'])
      expect(formula(parse(f))).toBe(f)
  })
  it('conserva las operaciones que no conoce', () => {
    expect(formula(parse('1d20[aut.3.intro]'))).toBe('1d20[aut.3.intro]')
    expect(parse('1d20[con>=]').mods[0].raw).toBe('con>=')
  })
  it('modificador en cada tirada y nunca en las cartas', () => {
    const r = parse('1d6,1d8,carta'); r.mod = '2'
    expect(formula(r)).toBe('1d6+2, 1d8+2, carta')
    r.mod = '{{FUE}}'
    expect(formula(r)).toBe('1d6+({{FUE}}), 1d8+({{FUE}}), carta')
  })
  it('separa sin romper paréntesis ni llaves', () => expect(split('1d(2,3),4d{a,b},c')).toEqual(['1d(2,3)', '4d{a,b}', 'c']))
  it('avisa de lo incompleto', () => {
    expect(problem(parse(''))).toBeTruthy()
    expect(problem(parse('501d6'))).toBeTruthy()
    expect(problem({ ...parse('1d6'), cmp: '>=', goal: '' })).toBeTruthy()
    for (const [, f] of PRESETS) expect(problem(parse(f))).toBe('')
    for (const m of MODS) expect(parse(`1d6[${m.code}${m.def.join('')}]`).mods[0]).toEqual({ code: m.code, args: m.def })
  })
  it('el ejemplo local coincide con lo que calcula la web', () => {
    const rnd = (faces: number, ...v: number[]) => () => (v.shift()! - 0.5) / faces
    // Resultados reales de la web para estas mismas caras.
    expect(sample(parse('2d20[ord+,des1-]'), rnd(20, 19, 14))).toMatchObject({ total: '19', exact: true, dice: [{ value: '14', off: true }, { value: '19', off: false }] })
    expect(sample(parse('4d6[ord-,des1+]'), rnd(6, 2, 5, 4, 2)).total).toBe('11')
    expect(sample(parse('5d10[con>=5]'), rnd(10, 1, 2, 3, 6, 10)).total).toBe('2 éxitos')
    expect(sample(parse('4d6[sum>=4]'), rnd(6, 6, 1, 4, 2)).total).toBe('10')
    expect(sample(parse('1d20+3[>=10,dif]'), rnd(20, 5)).total).toBe('8 · fallada por 2')
    expect(sample(parse('2d4[exp]'), rnd(4, 3, 4, 4, 2)).dice.map((d) => d.value)).toEqual(['3', '4', '4', '2'])
  })
  it('no promete el total de lo que solo sabe la web', () => { for (const f of ['1d6,1d8', 'carta', '1d20+{{FUE}}', '4d6[aum>=4]', '4d6[res<=2]']) expect(sample(parse(f)).exact).toBe(false) })
  it('resume una tirada de la web', () => {
    expect(served({ texto: '5d10[con>=5]', total: 22, resultado: 2, dados: [{ resultado: 1, disabled: true }] })).toEqual({ total: '2', note: 'suma 22', card: '', dice: [{ value: '1', off: true }] })
    expect(served({ texto: '6d4[exp]', total: 33, resultado: 1, dados: [] }).total).toBe('33')
    expect(served({ cartas: true, resultado: '/x.png', resultado_formateado: 'CORAZONES 09' })).toMatchObject({ card: '/x.png', note: 'CORAZONES 09' })
  })
})

describe('anexos y música', () => {
  const tree = [{ id: 1, titulo: 'Mundo', puede_editar: true, orden_contenido: ['item:5', 'folder:2'], carpetas: [{ id: 2, titulo: 'Ciudades', carpetas: [], items: [{ id: 6, titulo: 'Puerto' }] }], items: [{ id: 4, titulo: 'Nuevo' }, { id: 5, titulo: 'Mapa' }] }]
  it('respeta el orden y deja al final lo que falta en él', () => {
    expect(content(tree[0]).map((x) => x.data.id)).toEqual([5, 2, 4])
    expect(rows(tree, new Set([1])).map((x) => [x.id, x.depth, x.first, x.last])).toEqual([[1, 0, true, true], [5, 1, true, false], [2, 1, false, false], [4, 1, false, true]])
  })
  it('al buscar enseña también las carpetas que llevan al resultado', () => {
    expect(rows(tree, new Set(), (t) => t === 'Puerto').map((x) => x.id)).toEqual([1, 2, 6])
    expect(rows(tree, new Set(), (t) => t === 'nada')).toEqual([])
    expect(folders(tree).map((f) => f.id)).toEqual([1])
  })
  it('encuentra el número de los anexos', () => { expect(rootId('<info-partida\n      :id="17368"\n      :user-id="4"\n    >')).toBe(17368); expect(rootId('<p>')).toBe(0) })
  it('reconoce direcciones de YouTube y rechaza lo demás', () => {
    for (const u of ['https://www.youtube.com/watch?v=jNQXAC9IVRw&t=3', 'youtu.be/jNQXAC9IVRw?si=x', 'https://m.youtube.com/shorts/jNQXAC9IVRw', 'jNQXAC9IVRw']) expect(youtubeId(u)).toBe('jNQXAC9IVRw')
    for (const u of ['https://evil.com/watch?v=jNQXAC9IVRw', 'https://youtube.com/watch?v=corto', 'hola']) expect(youtubeId(u)).toBe('')
  })
  it('decide qué suena después', () => {
    const l = { modo: 'secuencial', repetir: false, pistas: [{ id: 1 }, { id: 2 }] }
    expect(nextTrack(l, 1).id).toBe(2)
    expect(nextTrack(l, 2)).toBeNull()
    expect(nextTrack({ ...l, repetir: true }, 2).id).toBe(1)
    expect(nextTrack({ ...l, modo: 'manual' }, 1)).toBeNull()
    expect(nextTrack({ ...l, pistas: [{ id: 1, repetir: true }] }, 1).id).toBe(1)
  })
})
