import type { Req, UploadFile } from '../types'
import type { Area } from './index'
import { n } from './util'

type Form = [string, string | number][]
const post = (path: string, form: Form = [], files: UploadFile[] = []): Req => ({ method: 'POST', path, form, ...(files.length ? { files } : {}) })
const json = (path: string, body: unknown): Req => ({ method: 'POST', path, json: body })
const yes = (v: unknown) => (v ? 'true' : 'false'), one = (v: unknown) => (v ? 1 : 0)
const str = (v: unknown, max = 100_000) => String(v ?? '').slice(0, max)
const pick = <T extends string>(v: unknown, of: readonly T[]): T => { if (!of.includes(v as T)) throw new Error('Opción no válida'); return v as T }
const num = (v: unknown) => { const x = Number(v); if (!Number.isFinite(x)) throw new Error('Número no válido'); return x }
/** Los binarios llegan como argumento propio: el puente solo los deja pasar así. */
const file = (field: string, meta: any, data: unknown): UploadFile[] => (data instanceof Uint8Array ? [{ field, name: str(meta?.name || field, 120), type: str(meta?.type || 'application/octet-stream', 80), data }] : [])

const C = '/combates', M = '/mazos/api', A = '/info'
const music = (g: unknown, what: 'playlist' | 'pista', body: object) => json(`/musica/api/partida/${n(g)}/${what}`, body)
const list = (folder: unknown, what: string, form: Form) => post(`${A}/carpeta/${n(folder)}`, [['accion', `grupo_ficha_${what}`], ...form])
const sheetField = { T: 'texto', ME: 'mensaje_enlace_id', I: 'imagen_url', E: 'enlace_url', F: 'enlace_url', P: 'personaje_id', AR: 'historia_autorol_id', C: 'carpeta_titulo' } as const
/** Cada tipo de elemento guarda su contenido en un campo distinto. */
const content = (type: keyof typeof sheetField, v: unknown): Form => { pick(type, Object.keys(sheetField) as (keyof typeof sheetField)[]); return [[sheetField[type], type === 'P' || type === 'AR' ? n(v) : str(v)]] }

export const play: Area = {
  get: [
    /^\/combates\/get-combatientes\/\d+\?biblioteca=(true|false)&turno=\d+$/,
    /^\/encuestas\/\d+$/,
    /^\/mazos\/api\/(barajas|baraja\/\d+|publico\/barajas|publico\/baraja\/\d+|partida\/\d+\/versiones|mazo\/\d+|mazo\/\d+\/permisos)$/,
    /^\/info\/ppal\/\d+\?vista=(lista|indice)$/, /^\/info\/(carpeta|item)\/\d+\?vista=lista$/, /^\/info\/carpeta\/\d+\?vista=personajes$/, /^\/info\/carpeta\/\d+\?accion=(historias_autorol|grupo_ficha(_nuevo|_destinos)?)$/, /^\/info\/(ppal|carpeta)\/\d+\?accion=grupos_(ficha|personajes)$/,
    /^\/partidas\/jugar\/\d+$/,
    /^\/musica\/api\/partida\/\d+\/biblioteca$/, /^\/musica\/api\/pista\/\d+$/, /^\/ficheros\/api\/gestor\?pagina=\d+&todos=1(&buscar=[^&]*)?$/,
  ],
  actions: {
    // ---------- combates ----------
    newCombat: (g, title, scene, o: any = {}) => post(`/partidas/api/combates/nuevo/${n(g)}`, [['titulo', str(title, 250)], ['iniciativa_fija', yes(o.fixed)], ['personajes', yes(o.pcs)], ['escena_id', n(scene)]]),
    delCombat: (g, id) => post(`/partidas/api/combates/borrar/${n(g)}`, [['combate_id', n(id)]]),
    activeCombat: (g, scene, id) => post(`/partidas/api/combates/set-activo/${n(g)}`, [['escena_id', n(scene)], ['combate_id', n(id)]]),
    addTurn: (id) => post(`${C}/add-turno/${n(id)}`),
    delTurn: (id, turn) => post(`${C}/del-turno/${n(id)}`, [['turno_numero', n(turn)]]),
    rollInit: (id, turn) => post(`${C}/tirar-iniciativas/${n(id)}`, [['turno_numero', n(turn)], ['ligero', 1]]),
    setInit: (id, init, value, kind = 'numero') => post(`${C}/set-iniciativa/${n(id)}`, [['iniciativa_id', n(init)], ['tipo', pick(kind, ['numero', 'carta'])], ['numero', num(value)]]),
    setLife: (id, who, now, max) => post(`${C}/set-vida/${n(id)}`, [['participante_id', n(who)], ['vida_actual', num(now)], ['vida_maxima', num(max)]]),
    actDone: (id, a, on) => post(`${C}/set-accion-finalizada/${n(id)}`, [['accion_id', n(a)], ['finalizada', yes(on)]]),
    actVisible: (id, a, on) => post(`${C}/set-accion-visible/${n(id)}`, [['estado', yes(on)], ['accion_id', n(a)]]),
    actName: (id, a, name) => post(`${C}/renombrar-accion/${n(id)}`, [['accion_id', n(a)], ['descripcion', str(name, 250)]]),
    copyFighter: (id, a) => post(`${C}/copiar-combatiente/${n(id)}`, [['accion_id', n(a)]]),
    delFighter: (id, a) => post(`${C}/eliminar-participante/${n(id)}`, [['accion_id', n(a)]]),
    setState: (a, turn, s: any) => post(`${C}/set-estado`, [['accion_id', n(a)], ...(s.id ? [['estado_id', n(s.id)]] as Form : []), ['estado_origen_id', n(s.source ?? 0)], ['turno_numero', n(turn)], ['duracion', n(s.turns ?? 0)], ['descripcion', s.source ? '' : str(s.name, 250)]]),
    delState: (id) => post(`${C}/quitar-estado`, [['estadoId', n(id)]]),
    saveGroups: (id, groups: any[], loose: number[]) => post(`${C}/guardar-grupos/${n(id)}`, [['datos', JSON.stringify({
      grupos: groups.map((g) => ({ id: n(g.id), descripcion: str(g.name, 90), miembros: g.members.map((m: any) => ({ accion_id: n(m.id), numero: Math.min(9999, n(m.order ?? 0)) })) })), sueltos: loose.map(n),
    })]]),
    addFighters: (id, turn, list: any[]) => post(`${C}/add-combatientes/${n(id)}`, [['datos', JSON.stringify({ turno_numero: n(turn), combatientes: list.map((x) => ({
      // «grupo» son todos los personajes jugadores; «grupo:12», un grupo de la partida.
      personajeId: /^grupo(:\d+)?$/.test(x.id) ? x.id : n(x.id), biblioteca: !!x.library, cantidad: Math.max(1, Math.min(100, n(x.count ?? 1))), vida_min: num(x.min ?? 0), vida_max: num(x.max ?? 0) })) })]]),

    // ---------- encuestas ----------
    vote: (poll, options: unknown[]) => post(`/encuestas/${n(poll)}`, [['accion', 'votar'], ['opcion_id', options.map(n).join(',')]]),

    // ---------- barajas propias ----------
    saveDeck: (d: any, back?: Uint8Array) => post(`${M}/baraja/guardar`, [...(d.id ? [['id', n(d.id)]] as Form : []), ['titulo', str(d.title, 120)], ['descripcion', str(d.desc)], ['observaciones', str(d.notes)], ['destino_sacada', 'M']], file('reverso', d.file, back)),
    delDeck: (id) => post(`${M}/baraja/${n(id)}/borrar`),
    submitDeck: (id) => post(`${M}/baraja/${n(id)}/enviar`),
    orderCards: (id, ids: unknown[]) => post(`${M}/baraja/${n(id)}/orden`, [['ids', JSON.stringify(ids.map(n))]]),
    addCards: (id, metas: any[], ...data: Uint8Array[]) => post(`${M}/baraja/${n(id)}/cartas-lote`, [], data.flatMap((d, i) => file('frontales', metas[i], d))),
    saveCard: (c: any, bg?: Uint8Array | null, front?: Uint8Array | null) => post(`${M}/carta/guardar`, [
      c.id ? ['id', n(c.id)] : ['baraja_id', n(c.deck)], ['nombre', str(c.name, 90)], ['codigo', str(c.code, 30)], ['obliga_barajar', one(c.shuffle)], ['reinicia_turno', one(c.restart)],
      ...(c.noBg ? [['quitar_fondo', 1]] as Form : []), ...(c.noFront ? [['quitar_frontal', 1]] as Form : []), ['textos', JSON.stringify((c.texts ?? []).slice(0, 12))],
    ], [...file('fondo', c.bgFile, bg), ...file('frontal', c.frontFile, front)]),
    delCard: (id) => post(`${M}/carta/${n(id)}/borrar`),
    addCardImage: (id, at: any, meta: any, data: Uint8Array) => post(`${M}/carta/${n(id)}/imagen`, [['x', num(at.x)], ['y', num(at.y)], ['ancho', num(at.ancho)], ['alto', num(at.alto)]], file('imagen', meta, data)),
    saveCardImage: (id, at: any, order: number) => post(`${M}/imagen/${n(id)}/guardar`, [['x', num(at.x)], ['y', num(at.y)], ['ancho', num(at.ancho)], ['alto', num(at.alto)], ['orden', n(order)]]),
    delCardImage: (id) => post(`${M}/imagen/${n(id)}/borrar`),

    // ---------- mazos en la mesa ----------
    addPile: (g, deck, name) => post(`${M}/mazo/anadir`, [['partida_id', n(g)], ['baraja_id', n(deck)], ['nombre', str(name, 120)]]),
    namePile: (id, name) => post(`${M}/mazo/${n(id)}/renombrar`, [['nombre', str(name, 120)]]),
    /** quitar, reiniciar, recoger las manos o reciclar los descartes. */
    pile: (id, what) => post(`${M}/mazo/${n(id)}/${pick(what, ['quitar', 'reiniciar', 'recoger', 'reciclar'])}`),
    shuffle: (id, zone) => post(`${M}/mazo/${n(id)}/barajar`, [['zona', pick(zone, ['mazo', 'descartes'])]]),
    moveCards: (id, m: any) => post(`${M}/mazo/${n(id)}/mover`, [
      ['origen', pick(m.from, ['mazo', 'descartes', 'mano'])], ['destino', pick(m.to, ['mazo', 'descartes', 'mano'])],
      ...(m.card ? [['carta_id', n(m.card)], ['mano_origen', str(m.fromHand, 60)], ['posicion', pick(m.where ?? 'arriba', ['arriba', 'abajo', 'azar'])]] as Form
        : [['cantidad', Math.max(1, Math.min(54, n(m.count ?? 1)))], ['seleccion', pick(m.pick ?? 'arriba', ['arriba', 'abajo', 'azar'])], ...(m.to === 'mano' ? [['posicion', pick(m.where ?? 'ultima', ['primera', 'ultima'])], ...(m.hand ? [['mano', str(m.hand, 60)]] : [])] : [])] as Form),
    ]),
    pilePerms: (id, data: unknown) => post(`${M}/mazo/${n(id)}/permisos/guardar`, [['datos', JSON.stringify(data)]]),

    // ---------- anexos ----------
    saveFolder: (root, f: any) => post(`${A}/ppal/${n(root)}`, [['accion', 'set_carpeta'], ['datos', JSON.stringify(f)]]),
    delFolder: (root, id) => post(`${A}/ppal/${n(root)}`, [['accion', 'del_carpeta'], ['carpeta_id', n(id)]]),
    bulkItems: (root, op, ids: unknown[], to?: number) => post(`${A}/ppal/${n(root)}`, [['accion', 'bulk_items'], ['operacion', pick(op, ['mover', 'borrar'])], ['items', JSON.stringify(ids.map(n))], ...(to ? [['carpeta_destino', n(to)]] as Form : [])]),
    moveFolder: (id, d) => post(`${A}/carpeta/${n(id)}`, [['accion', 'move_carpeta'], ['direccion', Number(d) < 0 ? -1 : 1]]),
    newItem: (folder, i: any) => post(`${A}/carpeta/${n(folder)}`, [['accion', 'nuevo_item'], ['titulo', str(i.title, 250)], ...(i.director === undefined ? [] : [['texto_director', str(i.director)]] as Form), ...content(i.type, i.value)]),
    saveItem: (id, i: any) => post(`${A}/item/${n(id)}`, [['accion', 'set_item'], ['item_id', n(id)], ['revision', str(i.revision, 80)], ['titulo', str(i.title, 250)], ...(i.director === undefined ? [] : [['texto_director', str(i.director)]] as Form), ...content(i.type, i.value)]),
    delItem: (id) => post(`${A}/item/${n(id)}`, [['accion', 'del_item'], ['item_id', n(id)]]),
    /** `ref` es «item:ID» o «folder:ID»: carpetas y elementos comparten orden. */
    orderAnnex: (kind, id, ref, side) => { if (!/^(item|folder):\d+$/.test(String(ref))) throw new Error('Referencia no válida'); return post(`${A}/${pick(kind, ['item', 'carpeta'])}/${n(id)}`, [['accion', 'ordenar_contenido'], ['referencia', ref], ['lado', pick(side, ['antes', 'despues'])]]) },

    /** Sin carpeta, todos los de la partida. */
    exportAnnex: (root, folder?) => ({ path: `${A}/${folder ? `carpeta/${n(folder)}` : `ppal/${n(root)}`}?accion=exportar_anexos` }),
    /** Copia hecha con «exportar». Sin carpeta de destino se crea una nueva con ese nombre. */
    importAnnex: (root, folder, json: string, name: string) => post(folder ? `${A}/carpeta/${n(folder)}` : `${A}/ppal/${n(root)}`, [['accion', 'importar_anexos'], ['datos', String(json)], ...(folder ? [] : [['carpeta_raiz', str(name, 250) || 'Anexos']] as Form)]),
    importTexts: (folder, json: string) => post(`${A}/carpeta/${n(folder)}`, [['accion', 'importar_json'], ['datos', String(json)]]),
    /** Dirección que puede leer cualquiera, sin cuenta. */
    shareAnnex: (kind, id) => post(`${A}/${pick(kind, ['item', 'carpeta'])}/${n(id)}`, [['accion', 'enlace_publico']]),

    /** Carpeta hecha a partir de un grupo: de los personajes de la partida, o de una ficha (equipo, armas, conjuros…). Sin `folder`, en la raíz. */
    addGroup: (root, folder, kind, group, title?) => post(folder ? `${A}/carpeta/${n(folder)}` : `${A}/ppal/${n(root)}`, [['accion', `agregar_grupo_${pick(kind, ['ficha', 'personajes'])}`], ['grupo_id', n(group)], ...(kind === 'ficha' ? [['titulo', str(title, 250)]] as Form : [])]),
    // Lista guardada en una carpeta de anexos: se maneja como la de una ficha, pero sin personaje.
    listSave: (folder, id, values: Record<string, unknown>) => list(folder, 'guardar', [['item_id', n(id)], ['variables', JSON.stringify(values)]]),
    listRemove: (folder, ids: unknown[]) => list(folder, 'borrar_varios', [['item_ids', ids.map(n).join(',')]]),
    listSort: (folder, ids: unknown[]) => list(folder, 'ordenar', [['item_ids', ids.map(n).join(',')]]),
    listMove: (folder, how, ids: unknown[], to: unknown[]) => list(folder, 'trasladar', [['modo', pick(how, ['copiar', 'mover'])], ['item_ids', ids.map(n).join(',')], ['destino_ids', to.map(n).join(',')]]),
    listImport: (folder, json: string) => list(folder, 'importar', [['contenido', String(json)]]),

    // ---------- música ----------
    newList: (g, title) => music(g, 'playlist', { accion: 'crear', titulo: str(title, 200) }),
    nameList: (g, id, title) => music(g, 'playlist', { accion: 'renombrar', playlist: n(id), titulo: str(title, 200) }),
    listMode: (g, id, mode) => music(g, 'playlist', { accion: 'modo', playlist: n(id), modo: pick(mode, ['secuencial', 'manual']) }),
    listLoop: (g, id, on) => music(g, 'playlist', { accion: 'repetir', playlist: n(id), repetir: !!on }),
    delList: (g, id) => music(g, 'playlist', { accion: 'borrar', playlist: n(id) }),
    newTrack: (g, list, t: any) => music(g, 'pista', { accion: 'crear', playlist: n(list), titulo: str(t.title, 200), ...(t.youtube ? { youtube_id: str(t.youtube, 11) } : { fichero: n(t.file) }), ...(t.ms ? { duracion_ms: n(t.ms) } : {}) }),
    trackLoop: (g, id, on) => music(g, 'pista', { accion: 'repetir', pista: n(id), repetir: !!on }),
    trackPublic: (g, id, on) => music(g, 'pista', { accion: 'publicar', pista: n(id), publica: !!on }),
    moveTrack: (g, id, to) => music(g, 'pista', { accion: 'mover', pista: n(id), destino: n(to) }),
    orderTracks: (g, list, ids: unknown[]) => music(g, 'pista', { accion: 'reordenar', playlist: n(list), orden: ids.map(n) }),
    delTrack: (g, id) => music(g, 'pista', { accion: 'borrar', pista: n(id) }),

    /** Prueba de una tirada en el servidor; no se guarda ni la ve nadie. */
    tryRoll: (formula) => post('/dados/tirar/previsualizacion', [['modo_constructor', 1], ['tiradas', str(formula, 2000)], ['valores_prueba', '{}']]),
  },
}
