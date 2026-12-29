import type { UploadFile } from '../types'
import type { Area } from './index'
import { n } from './util'

type Pair = [string, string | number]
/** El puente entre procesos solo transporta bytes como argumento suelto: el nombre y el tipo van aparte. */
interface FileInfo { name: string; type: string }
export interface CharacterData {
  name: string; role: string; sheet: number | null; visible: boolean; shared: boolean; groups: number[]; image: string
  /** Solo dirección: sin él no se tocan los jugadores asignados. */
  players?: number[]
}
export interface AvatarData { round: boolean; border: number; color: string; crop: { x: number; y: number; ancho: number; alto: number } }

const file = (field: string, info?: FileInfo | null, data?: Uint8Array | null): UploadFile[] => (info && data ? [{ field, name: info.name, type: info.type || 'application/octet-stream', data }] : [])
const ids = (l: unknown[]) => { if (!l.length) throw new Error('No hay nada elegido'); return l.map(n).join(',') }
const pick = <T extends string>(v: unknown, list: readonly T[]): T => { if (!list.includes(v as T)) throw new Error('Opción no válida'); return v as T }
const avatar = (a: AvatarData): Pair[] => [
  ['avatar_circular', String(!!a.round)], ['avatar_borde', n(a.border)], ['avatar_color', a.color],
  ...Object.entries(a.crop).map(([k, v]): Pair => [`avatar_recorte_${pick(k, ['x', 'y', 'ancho', 'alto'])}`, Number(v).toFixed(6)]),
]
const LIST = '/api/fichas/lista', MODEL = '/api/fichas/modelo', LIB = '/personajes/biblioteca/api'
const people = (game: unknown, kind: unknown, user: unknown, accion: string) => ({ method: 'POST' as const, path: `/partidas/configurar-partida/${n(game)}/participantes`, form: [['tipo', pick(kind, ['J', 'V', 'D'])], ['usuario_id', n(user)], ['accion', accion]] as Pair[] })
const perform = (game: unknown, id: unknown, accion: string, form: Pair[] = [], files: UploadFile[] = []) => ({ method: 'POST' as const, path: `/personajes/api/acciones-partida/${n(game)}/${n(id)}`, form: [['accion', accion], ...form] as Pair[], files })
const item = (character: unknown, group: unknown): Pair[] => [['personaje_id', n(character)], ['grupo_id', n(group)]]

export const game: Area = {
  get: [
    /^\/partidas\/configurar-partida\/\d+\?paso=(basicos|fichas|participantes)(&reglamento=[^&]*&busqueda=[^&]*&oficial=[01]&pagina=\d+)?$/,
    /^\/partidas\/\d+$/, /^\/partidas\/comprobar-reactivacion\/\d+$/, /^\/partidas\/api\/refresh-sheet-assign\/\d+$/,
    /^\/partidas\/configurar-partida\/\d+\/fichas\/\d+\/ver$/,
    /^\/api\/fichas\/modelo\/listado(\/(ver\/\d+|reglamentos|creadores))?(\?|$)/, /^\/api\/fichas\/modelo\/(relaciones|valores-campos)\/\d+(\?ids=[\d,]+)?$/, /^\/api\/fichas\/modelo\/importar\/titulo-disponible\?/,
    /^\/api\/fichas\/lista\/(get-lista|nuevo-item|destinos)\/\d+\/\d+(\?partida=\d+)?$/, /^\/personajes\/tiradas-personaje\/\d+$/,
    /^\/personajes\/api\/acciones-partida\/\d+\/\d+$/, /^\/personajes\/biblioteca\/api\/(ficha\/\d+|editar\/\d+|destinos\?.*)$/, /^\/reglamentos\/get$/,
    /^\/api\/fichas\/modelo\/migracion\/previo\/\d+\/\d+$/, /^\/api\/fichas\/personaje\/migracion\/\d+\/perdidas$/,
    /^\/partidas\/buscar-texto\?id_partida=\d+&texto_buscar=[^&]+&tipo=(mensaje|escena|personaje|anexo|tablero|combate)&pg=\d+$/,
  ],
  actions: {
    // Partida
    saveBasics: (game, form: Pair[], coverInfo, cover, backInfo, back) => {
      n(game)
      // El formulario lleva dentro la partida: tiene que ser la misma que se está editando.
      if (!form.some(([k, v]) => k === 'partida_id' && Number(v) === Number(game))) throw new Error('El formulario no es de esta partida')
      return { method: 'POST', path: '/partidas/grabar-partida', form: form.filter(([k]) => k !== 'csrfmiddlewaretoken'), files: [...file('imagen', coverInfo, cover), ...file('fondo', backInfo, back)] }
    },
    /** Según la partida, la web borra al momento o contesta con un formulario que hay que confirmar. */
    removeGame: (game) => ({ path: `/partidas/borrar-partida/${n(game)}` }),
    confirmRemoveGame: (game, form: Pair[]) => ({ method: 'POST', path: `/partidas/borrar-partida/${n(game)}`, form }),
    addModel: (game, id) => ({ method: 'POST', path: `/partidas/configurar-partida/${n(game)}/fichas/${n(id)}/anadir` }),
    dropModel: (game, id) => ({ method: 'POST', path: `/partidas/configurar-partida/${n(game)}/fichas/${n(id)}/quitar` }),
    addPerson: (game, kind, user) => people(game, kind, user, 'anadir'),
    dropPerson: (game, kind, user) => people(game, kind, user, 'quitar'),
    setPerson: (game, user, kind, status) => ({ path: `/partidas/set-participante/${n(game)}/${n(user)}/${pick(kind, ['J', 'V', 'D'])}/${pick(status, ['A', 'E', 'R', 'X', 'S', 'M'])}` }),
    answerRequest: (message, accion: string) => ({ method: 'POST', path: `/partidas/responder-peticion/${n(message)}`, form: [['accion', accion]] }),
    apply: (game, kind, subject: string, html: string) => ({ method: 'POST', path: `/partidas/pedir/${n(game)}`, form: [['tipo', pick(kind, ['plaza', 'vip'])], ['asunto', subject], ['texto', html]] }),
    leave: (game, reason: string, never: boolean) => ({ method: 'POST', path: `/partidas/abandonar/${n(game)}`, form: [['motivo', reason], ['no_reclutar', never ? '1' : '0']] }),
    allowRecruit: (game, user?) => ({ method: 'POST', path: `/partidas/permitir-reclutar/${n(game)}`, form: user ? [['usuario_id', n(user)]] : [] }),

    // Personajes
    saveCharacter: (game, id, d: CharacterData, a?: AvatarData | null, info?, data?) => {
      const form: Pair[] = [['partida_id', n(game)], ['ficha', d.sheet ? n(d.sheet) : ''], ['nombre', d.name], ['rol', d.role], ['compartido', String(!!d.shared)]]
      if (a && data) form.push(...avatar(a))
      else if (!d.image.startsWith('/static/imgs_yogur')) form.push(['imagen', d.image])
      if (d.shared || d.visible) form.push(['visible', 'true'])
      d.groups.forEach((g) => form.push(['grupos', n(g)]))
      if (d.players) { form.push(['jugadores_actualizar', '1']); d.players.forEach((u) => form.push(['jugadores', n(u)])) }
      return { method: 'POST', path: id ? `/personajes/${n(id)}` : '/partidas/nuevo-personaje', form, files: a && data ? file('avatar', info, data) : [] }
    },
    setAvatar: (id, a: AvatarData, info?, data?) => ({ method: 'POST', path: `/personajes/avatar/${n(id)}`, form: avatar(a), files: file('avatar', info, data) }),
    removeCharacter: (game, id) => ({ method: 'POST', path: `/partidas/api/borrar-personaje/${n(game)}/${n(id)}` }),
    duplicateCharacter: (game, id, name: string) => perform(game, id, 'duplicar', [['nombre', name], ['destino', '']]),
    copyCharacter: (game, id, dest) => perform(game, id, 'copiar', [['nombre', ''], ['destino', n(dest)]]),
    shareCharacter: (game, id) => perform(game, id, 'exportar', [['nombre', ''], ['destino', '']]),
    importCharacter: (game, id, info, data) => perform(game, id, 'importar_json', [['nombre', ''], ['destino', ''], ['confirmar', '1']], file('fichero_json', info, data)),
    exportCharacter: (game, id) => ({ path: `/personajes/api/acciones-partida/${n(game)}/${n(id)}?accion=exportar_json` }),
    setCharacterGroups: (game, id, groups: number[]) => ({ method: 'POST', path: `/partidas/api/set-pj-grupos/${n(game)}/${n(id)}`, form: groups.map((g): Pair => ['grupos', n(g)]) }),
    saveGroup: (game, id, d: { name: string; players: boolean; vips: boolean; icon?: string }, info?, data?) => ({
      method: 'POST', path: `/partidas/api/set-grupo/${n(game)}/${n(id)}`,
      form: [['descripcion', d.name], ['visible_jugadores', d.players ? 1 : 0], ['visible_vips', d.vips ? 1 : 0], ...(d.icon ? [['icono', d.icon] as Pair] : [])], files: file('imagen', info, data),
    }),
    removeGroup: (id) => ({ path: `/partidas/api/borrar-grupo/${n(id)}` }),
    updateSheet: (id) => ({ method: 'POST', path: `/api/fichas/personaje/actualizar-ficha/${n(id)}` }),

    // Listas de objetos de una ficha
    saveItem: (character, group, id, values: Record<string, unknown>) => ({ method: 'POST', path: `${LIST}/set-item`, form: [...item(character, group), ['item_id', n(id)], ['variables', JSON.stringify(values)]] }),
    removeItems: (character, group, list: number[]) => ({ method: 'POST', path: `${LIST}/borrar-items`, form: [...item(character, group), ['item_ids', ids(list)]] }),
    sortItems: (character, group, list: number[]) => ({ method: 'POST', path: `${LIST}/ordenar-items`, form: [...item(character, group), ['item_ids', ids(list)]] }),
    setItemOrder: (character, group, mode) => ({ method: 'POST', path: `${LIST}/orden-vista`, form: [...item(character, group), ['modo', pick(mode, ['personalizado', 'alfabetico', 'anadido'])]] }),
    moveItems: (character, group, how, list: number[], dest: number[], game?) => ({ method: 'POST', path: `${LIST}/trasladar-items`, form: [['accion', pick(how, ['copiar', 'mover'])], ...item(character, group), ...(game ? [['partida_id', n(game)] as Pair] : []), ['item_ids', ids(list)], ['destino_ids', ids(dest)]] }),
    importItems: (character, group, json: string) => ({ method: 'POST', path: `${LIST}/importar-items`, form: [...item(character, group), ['contenido', json]] }),

    // Modelos de ficha
    /** `metas` y `data` van a la par: cada fondo nuevo, con el campo donde lo espera la web. */
    saveModel: (basics: any, pages: unknown[], removed: unknown, metas: (FileInfo & { field: string })[] = [], ...data: Uint8Array[]) => ({
      method: 'POST', path: `${MODEL}/save`,
      form: [['basicos', JSON.stringify(basics)], ['paginas', JSON.stringify(pages)], ['eliminados', JSON.stringify(basics.id ? removed : {})], ['eliminar_fondo', basics.eliminarFondo ? '1' : '0'], ['aplicar_fondo_intensidad', basics.aplicarFondoIntensidad ? '1' : '0']],
      files: metas.flatMap((x, i) => { if (!/^fondo(_(pagina|grupo)_[\w-]+)?$/.test(x.field)) throw new Error('Fondo no válido'); return file(x.field, x, data[i]) }),
    }),
    /** Pasa todos los personajes de un modelo a su nueva versión, con aviso y plazo. */
    startMove: (from, to) => ({ method: 'POST', path: `${MODEL}/migracion/iniciar`, form: [['origen', n(from)], ['destino', n(to)]] }),
    stopMove: (id) => ({ method: 'POST', path: `${MODEL}/migracion/cancelar`, form: [['migracion', n(id)]] }),
    /** «migrar» cambia el personaje sin vuelta atrás; «probar» crea una copia para verla. */
    moveCharacter: (id, how) => ({ method: 'POST', path: `/api/fichas/personaje/migracion/${n(id)}/${pick(how, ['migrar', 'probar'])}` }),
    removeModel: (id) => ({ method: 'POST', path: `${MODEL}/borrar`, form: [['id_ficha', n(id)]] }),
    duplicateModel: (id) => ({ path: `/personajes/duplicar/${n(id)}` }),
    exportModel: (id) => ({ path: `${MODEL}/exportar/${n(id)}` }),
    tryModel: (id) => ({ method: 'POST', path: `${MODEL}/probar/${n(id)}` }),
    importModel: (title: string, system, info, data) => ({ method: 'POST', path: `${MODEL}/importar`, form: [['titulo', title], ['reglamento_id', n(system)]], files: file('fichero', info, data) }),

    // Biblioteca de personajes
    libraryCopy: (game, list: number[], group?, anySystem?: boolean) => ({ method: 'POST', path: `${LIB}/copiar`, form: [...list.map((x): Pair => ['pj', n(x)]), ['partida', n(game)], ...(group ? [['grupo', n(group)] as Pair] : []), ...(anySystem ? [['todos_reglamentos', '1'] as Pair] : [])] }),
    libraryEdit: (id, system, html: string, tags: number[]) => ({ method: 'POST', path: `${LIB}/editar/${n(id)}`, form: [['reglamento', n(system)], ['descripcion', html], ...tags.map((t): Pair => ['etiquetas', n(t)])] }),
    libraryRemove: (id) => ({ method: 'POST', path: `${LIB}/retirar/${n(id)}` }),
  },
}
