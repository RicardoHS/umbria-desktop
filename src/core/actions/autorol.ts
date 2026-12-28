import type { UploadFile } from '../types'
import type { Area } from './index'
import { n } from './util'

type Pair = [string, string | number]
export interface FileInfo { field: 'portada' | 'fondo'; name: string; type: string }
const A = '/autorol/api', post = (path: string, form: Pair[], files?: UploadFile[]) => ({ method: 'POST' as const, path: `${A}/${path}`, form, ...(files?.length ? { files } : {}) })
const s = (v: unknown) => String(v ?? ''), ids = (l: unknown) => JSON.stringify((Array.isArray(l) ? l : [l]).map(n)), one = <T extends string>(v: unknown, ok: readonly T[]): T => { if (!ok.includes(v as T)) throw new Error('Valor no válido'); return v as T }
const COLORS = ['negro', 'gris', 'rojo', 'verde', 'azul'] as const, STATES = ['E', 'B', 'R', 'L'] as const
/** Tamaño vacío: la distribución de escritorio. `autorol=4` pide el reproductor actual de la web. */
const SIZE = 'tamano=&autorol=4'

export const autorol: Area = {
  get: [
    /^\/autorol\/(certamen|detalle\/[\w-]+)\/?$/,
    /^\/autorol\/api\/historia\/(get\/\d+$|check-titulo\?titulo=[^&]*$)/,
    /^\/autorol\/api\/escena\/(load|autografos|previsualizar)\/\d+$/, /^\/autorol\/api\/partida\/get-variables-test\/\d+$/,
    /^\/autorol\/api\/(etiquetas\/listado|get-items|item\/listado|escenario\/listado)\/\d+$/, /^\/autorol\/api\/item\/usos\/\d+\/\d+\?todos=1$/, /^\/autorol\/api\/frame\/listado\/\d+\?tamano=\w+$/,
    /^\/autorol\/api\/exportar\/(json|html|txt)\/\d+(\?[\w=&%.-]*)?$/,
  ],
  actions: {
    // ---- jugar. Son GET en la web, pero crean la partida o la hacen avanzar: por eso no van en `get`.
    info: (id) => ({ path: `${A}/historia/get-historia/${n(id)}?${SIZE}` }),
    /** `quiet` recupera la escena sin volver a aplicar sus consecuencias; `scene` salta a una escena concreta. */
    play: (id, o: { quiet?: boolean; restart?: boolean; scene?: number } = {}) => {
      const e = o.scene ? n(o.scene) : 0
      return { path: `${A}/historia/jugar/${n(id)}/${e}?${SIZE}${o.restart ? '&reiniciar=1' : ''}${e ? `&escenaId=${e}` : ''}${o.quiet ? '&ci=1' : ''}` }
    },
    follow: (frame, link) => ({ path: `${A}/enlace/seguir/${n(frame)}/${n(link)}` }),
    setVariable: (game, name, value) => post(`partida/set-variable-test/${n(game)}`, [['variable', s(name)], ['valor', s(value)]]),
    publish: (game) => post('historia/rpe', [['partidaId', n(game)]]),

    // ---- historia
    create: (title) => post('historia/nueva', [['titulo', s(title)]]),
    remove: (id) => post('historia/borrar', [['historiaId', n(id)]]),
    /** Las casillas solo se envían marcadas, como en la web. */
    saveStory: (id, d, f?: FileInfo | null, data?: Uint8Array | null) => post('historia/save', [
      ['historiaId', n(id)], ['titulo', s(d.titulo)], ['estado', s(d.estado)], ['sinopsis', s(d.sinopsis)], ['observaciones', s(d.observaciones)],
      ...(['exportacion', 'multijugador', 'librojuego', 'permiteEnlaces'] as const).filter((k) => d[k]).map((k): Pair => [k, '1']), ...(d.rpw ? [['modulo', '1'] as Pair] : []), ...(d.css ? [['css', s(d.css)] as Pair] : []),
    ], f && data ? [{ field: one(f.field, ['portada', 'fondo'] as const), name: f.name, type: f.type || 'application/octet-stream', data }] : []),

    // ---- escenas
    saveScene: (story, scene) => post('escena/save', [['escena', JSON.stringify(scene)], ['historiaId', n(story)]]),
    copyScene: (id) => post('escena/duplicar', [['escenaId', n(id)]]),
    removeScenes: (list) => post('escena/borrar', [['ids', ids(list)]]),
    setState: (list, v) => post('escena/set-estado', [['estado', one(v, STATES)], ['ids', ids(list)]]),
    setChapter: (list, v) => post('escena/set-escenario', [['escenarioId', n(v)], ['ids', ids(list)]]),
    setTags: (list, tags: string[]) => post('escena/set-etiquetas', [['etiquetas', JSON.stringify(tags)], ['ids', ids(list)]]),
    dropTags: (list, tags: string[]) => post('escena/remove-etiquetas', [['etiquetas', JSON.stringify(tags)], ['ids', ids(list)]]),
    mark: (id, color, exists) => post(`marcador/${exists ? 'actualizar' : 'crear'}`, [['escenaId', n(id)], ['color', one(color, COLORS)]]),
    unmark: (id) => post('marcador/eliminar', [['escenaId', n(id)]]),

    // ---- textos
    moveText: (id, dir) => post('mover-texto', [['textoId', n(id)], ['movimiento', dir < 0 ? -1 : 1]]),
    removeText: (id) => post('texto/borrar', [['textoId', n(id)]]),
    textToScene: (id) => post('texto/escena', [['textoId', n(id)]]),
    linksToText: (scene) => post('mover-enlaces-a-texto', [['escenaId', n(scene)]]),

    // ---- enlaces
    saveLink: (l) => post('enlace/save', [
      ['enlaceId', n(l.id)], ['texto', s(l.texto)], ['instanciaTextoId', n(l.instanciaTextoId)], ['destinoTipo', one(l.destino.tipo, ['E', 'N', 'G', 'R', 'X'] as const)], ['destinoId', n(l.destino.id || 0)],
      ['frameDestino', s(l.frame)], ['siempreVisible', String(!!l.siempreVisible)], ['ancho', Math.min(12, Math.max(1, n(l.ancho)))], ['test', String(!!l.test)],
    ]),
    removeLink: (id) => post('enlace/borrar', [['enlaceId', n(id)]]),
    moveLink: (id, dir) => post('enlace/mover', [['enlaceId', n(id)], ['direccion', dir < 0 ? -1 : 1]]),
    retarget: (id, scene) => post('enlace/cambiar-destino', [['enlaceId', n(id)], ['destinoId', n(scene)]]),

    // ---- condiciones y consecuencias
    saveControl: (kind, id, owner, op, slug, value) => post('control/save', [
      ['tipo', one(kind, ['COND', 'CONS'] as const)], ['id', n(id)], ['instancia', JSON.stringify(owner)],
      ['accion', kind === 'COND' ? one(op, ['==', '!=', '>=', '>', '<=', '<'] as const) : one(op, ['=', '+', '-', '*'] as const)], ['slug', s(slug)], ['valor', s(value)],
    ]),
    removeControl: (kind, id) => post('control/borrar', [['id', n(id)], ['tipo', one(kind, ['COND', 'CONS'] as const)]]),

    // ---- objetos, escenarios, etiquetas y marcos
    saveItem: (story, i) => post('item/save', [['itemId', n(i.id)], ['nombre', s(i.nombre)], ['slug', s(i.slug)], ['descripcion', s(i.descripcion)], ['explicacion', s(i.explicacion)], ['historiaId', n(story)], ['tipoId', n(i.tipoId || 0)], ['multijugador', String(!!i.multijugador)]]),
    removeItem: (story, id) => post('item/borrar', [['itemId', n(id)], ['historiaId', n(story)]]),
    /** La web usa `grupoId` al crear e `id` al modificar. */
    saveGroup: (story, g) => post('item/grupo/save', [g.id ? ['id', n(g.id)] : ['grupoId', 0], ['titulo', s(g.nombre)], ...(['descripcion', 'textoSuma', 'textoResta', 'textoAsigna', 'textoComprueba'] as const).map((k): Pair => [k, s(g[k])]), ['historiaId', n(story)]]),
    removeGroup: (id) => post('item/grupo/borrar', [['grupoId', n(id)]]),
    saveChapter: (story, c) => post(`escenario/save/${n(story)}`, [['id', n(c.id)], ['titulo', s(c.titulo)], ['enlaces', ids(c.enlaces ?? [])], ['numeraSecciones', String(!!c.numeraSecciones)]]),
    moveChapter: (id, dir) => post('escenario/mover', [['escenarioId', n(id)], ['direccion', dir < 0 ? '-' : '+']]),
    removeChapter: (id) => post('escenario/borrar', [['id', n(id)]]),
    saveTag: (story, t) => post(t.id ? 'etiquetas/save' : 'etiquetas/nueva', [t.id ? ['etiquetaId', n(t.id)] : ['historiaId', n(story)], ['descripcion', s(t.descripcion)], ['instrucciones', s(t.instrucciones)]]),
    removeTag: (id) => post('etiquetas/borrar', [['etiquetaId', n(id)]]),
    saveFrames: (story, size, frames, removed) => post('frame/save', [['historiaId', n(story)], ['tamano', one(size, ['ordenador', 'MovilVertical', 'MovilHorizontal', 'TabletVertical', 'TabletHorizontal'] as const)], ['frames', JSON.stringify(frames)], ['eliminados', ids(removed)]]),
  },
}
