import type { Req } from '../types'
import type { Area } from './index'
import { n } from './util'

type Form = [string, string | number][]
const T = '/tableros3/', C = '/combates/', D = '/mazos/api/tablero/'
const post = (path: string, f: Record<string, unknown>): Req => ({
  method: 'POST', path,
  form: Object.entries(f).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => [k, typeof v === 'boolean' ? String(v) : (v as string | number)]) as Form,
})
/** Coordenadas y tamaños: números finitos, con decimales y signo. */
const r = (v: unknown): number => { const x = Number(v); if (!Number.isFinite(x)) throw new Error('Número no válido'); return x }
const one = <A extends string>(v: string, ...ok: A[]): A => { if (!ok.includes(v as A)) throw new Error('Valor no válido'); return v as A }
const file = (field: string, name?: string, type?: string, data?: Uint8Array) => (data ? { file: { field, name: name || 'imagen', type: type || 'image/png', data } } : {})

export const board: Area = {
  get: [
    /^\/tableros3\/tiradas-pendientes\?escena_id=\d+(&rechazadas=1)?$/,
    /^\/tableros3\/get-(tablero|marcadores)\/\d+$/, /^\/tableros3\/get-(figuras|capa-niebla|trazos)\/\d+\/\d+$/, /^\/tableros3\/fondos\?(tablero_id|partida_id)=\d+$/,
    /^\/tableros3\/plantillas\?tablero_id=\d+$/, /^\/tableros3\/(personajes|tirada)\/\d+$/, /^\/tableros3\/tiradas\/\d+(\?desde=\d+|\/grupo\?clave=[\w-]+(&antes=\d+)?)?$/,
    /^\/combates\/get-combatientes\/\d+\?biblioteca=(true|false)&turno=\d+$/,
    /^\/mazos\/api\/tablero\/\d+\/cartas\?turno=\d+$/, /^\/musica\/api\/tablero\/\d+\/estado$/,
  ],
  actions: {
    // Figuras. El servidor las llama «acciones»: una por participante y turno.
    move: (id, turn, x, y, size) => post(`${T}set-movimiento`, { accion_id: n(id), turno_numero: n(turn), x: Math.round(r(x)), y: Math.round(r(y)), tam: r(size) }),
    /** `steps` son pasos de 10°, con signo. */
    rotate: (id, steps) => post(`${T}rotar`, { accion_id: n(id), direccion: Math.trunc(r(steps)) }),
    remove: (id) => post(`${T}borrar`, { accion_id: n(id) }),
    show: (fight, id, mode, pct?) => post(`${C}set-accion-visible/${n(fight)}`, { estado: one(mode, 'visible', 'invisible', 'transparente'), accion_id: n(id), transparencia: mode === 'transparente' ? n(pct ?? 50) : undefined }),
    state: (id, origin, name, turn, length) => post(`${C}set-estado`, { accion_id: n(id), estado_origen_id: n(origin), turno_numero: n(turn), duracion: n(length), descripcion: origin ? '' : String(name) }),
    unstate: (id) => post(`${C}quitar-estado`, { estadoId: n(id) }),
    life: (fight, who, now, max) => post(`${C}set-vida/${n(fight)}`, { participante_id: n(who), vida_actual: Math.trunc(r(now)), vida_maxima: Math.trunc(r(max)) }),
    done: (fight, id, on) => post(`${C}set-accion-finalizada/${n(fight)}`, { accion_id: n(id), finalizada: !!on }),
    add: (fight, turn, boardId, at, list: any[]) => post(`${C}add-combatientes/${n(fight)}`, {
      datos: JSON.stringify({
        turno_numero: n(turn), ...(at ? { pos_x: Math.round(r(at.x)), pos_y: Math.round(r(at.y)) } : {}), tablero_id: n(boardId),
        combatientes: list.map((c) => ({ personajeId: c.id, biblioteca: !!c.library, cantidad: n(c.count), vida_min: n(c.min), vida_max: n(c.max) })),
      }),
    }),
    // Turnos del combate asociado
    addTurn: (fight) => post(`${C}add-turno/${n(fight)}`, {}),
    delTurn: (fight, turn) => post(`${C}del-turno/${n(fight)}`, { turno_numero: n(turn) }),
    initiatives: (fight, turn) => post(`${C}tirar-iniciativas/${n(fight)}`, { turno_numero: n(turn), ligero: 1 }),
    // Niebla. `rev` evita pisar lo que haya cambiado otra persona: el servidor responde 409.
    fog: (id, turn, rev, on) => post(`${T}set-capa-niebla`, { tablero_id: n(id), turno_numero: n(turn), revision: n(rev), activa: !!on }),
    paint: (id, turn, rev, p) => post(`${T}pintar-capa-niebla`, {
      tablero_id: n(id), turno_numero: n(turn), revision: n(rev), accion: one(p.mode, 'descubrir', 'cubrir'), forma: one(p.shape, 'cuadrado', 'circulo'),
      ancho: r(p.w), alto: r(p.h), ajustar_cuadricula: !!p.snap, puntos: JSON.stringify(p.points.map((q: number[]) => [r(q[0]), r(q[1])])),
    }),
    // Dibujos
    stroke: (id, turn, s, old?) => post(`${T}${old ? 'set-trazo' : 'add-trazo'}`, {
      tablero_id: n(id), turno_numero: n(turn), trazo_id: old ? n(old) : undefined,
      datos: JSON.stringify({ tipo: one(s.tipo, 'libre', 'linea', 'flecha', 'circulo', 'cuadrado'), color: s.color, grosor: r(s.grosor), relleno: !!s.relleno, geometria: s.geometria.map(r) }),
    }),
    unstroke: (id, turn) => post(`${T}borrar-trazo`, { trazo_id: n(id), turno_numero: n(turn) }),
    lock: (id, on) => post(`${T}bloqueo-dibujo`, { tablero_id: n(id), bloqueado: on ? 1 : 0 }),
    // Marcadores: el modelo (plantilla) y cada copia puesta en el tablero
    template: (id, t, name?, type?, data?) => ({
      ...post(`${T}set-marcador`, { tablero_id: n(id), marcador_id: n(t.id), descripcion: String(t.descripcion), alto: r(t.alto), ancho: r(t.ancho), soloDirector: !!t.soloDirector, ajustarGrid: !!t.ajustarGrid }),
      ...file('imagenFichero', name, type, data),
    }),
    delTemplate: (id) => post(`${T}borrar-marcador`, { marcador_id: n(id) }),
    collections: (id, groups: number[]) => post(`${T}cargar-plantillas`, { tablero_id: n(id), grupos: JSON.stringify(groups.map(n)) }),
    place: (template, x, y, name) => post(`${T}add-instancia-marcador`, { posX: Math.round(r(x)), posY: Math.round(r(y)), marcador_id: n(template), descripcion: String(name) }),
    setMark: (m) => post(`${T}set-instancia-marcador`, { posicion_id: n(m.id), posX: Math.floor(r(m.posX)), posY: Math.floor(r(m.posY)), giro: r(m.giro), descripcion: String(m.descripcion), tam: r(m.tam), opacidad: r(m.opacidad), visible: !!m.visible }),
    delMark: (id) => post(`${T}borrar-instancia-marcador`, { posicion_id: n(id) }),
    // Cartas sobre el tablero. La posición es la de su centro.
    putCard: (id, pile, card, x, y, turn) => post(`${D}${n(id)}/cartas/poner`, { mazo_id: n(pile), carta_id: n(card), posX: Math.round(r(x)), posY: Math.round(r(y)), turno: n(turn) }),
    moveCard: (id, card, x, y) => post(`${D}${n(id)}/carta/${n(card)}/mover`, { posX: Math.round(r(x)), posY: Math.round(r(y)) }),
    dropCard: (id, card) => post(`${D}${n(id)}/carta/${n(card)}/quitar`, {}),
    cardWidth: (id, width) => post(`${D}${n(id)}/cartas/ancho`, { ancho: n(Math.round(r(width))) }),
    /** Lo que suena para todos. Solo dirección. */
    music: (id, what, track?, ms?) => ({
      method: 'POST', path: `/musica/api/tablero/${n(id)}/control`,
      json: { accion: one(what, 'play', 'pausa', 'reanudar', 'siguiente', 'anterior', 'seek', 'stop'), ...(track ? { pista: n(track) } : {}), ...(['pausa', 'reanudar', 'seek'].includes(what) ? { posicion_ms: Math.max(0, Math.round(r(ms ?? 0))) } : {}) },
    }),
    // Tableros
    save: (game, b, name?, type?, data?) => ({
      ...post(`${T}${b.id ? 'set-tablero' : 'nuevo-tablero'}`, {
        tablero_id: n(b.id), titulo: String(b.titulo), partida_id: n(game), escena_id: n(b.escena_id), visible: !!b.visible, grid_ancho: r(b.grid_ancho), grid_alto: r(b.grid_alto), grid_filas: 1, grid_columnas: 1,
        grid_left: r(b.grid_left), grid_top: r(b.grid_top), grid_color: String(b.grid_color), grid_mostrar: !!b.grid_mostrar, grid_snap: !!b.grid_snap,
        tipo_fondo: one(b.tipo_fondo, 'F', 'B', 'U'), imagenURL: String(b.imagenURL ?? ''), fondo_biblioteca_id: b.fondo_biblioteca_id ? n(b.fondo_biblioteca_id) : undefined,
      }),
      ...file('imagen_fichero', name, type, data),
    }),
    // La web usa un nombre u otro según la pantalla.
    drop: (id) => post(`${T}borrar-tablero`, { tablero_id: n(id), tableroId: n(id) }),
    active: (id, on, scene?) => post(`${T}set-tablero-activo`, { tablero_id: n(id), activo: !!on, escena_id: scene ? n(scene) : undefined }),
    visible: (id, on) => post(`${T}set-tablero-visible`, { tablero_id: n(id), visible: !!on }),
    /** Lleva al mensaje tiradas hechas en el tablero, con el mismo resultado. Las que se dejan no se vuelven a ofrecer. */
    takeRolls: (scene, message, take: unknown[], leave: unknown[]) => ({
      method: 'POST', path: `${T}tiradas-trasladar`,
      form: [['escena_id', n(scene)], ...(message ? [['mensaje_id', n(message)]] : []), ...take.map((x) => ['aceptar', n(x)]), ...leave.map((x) => ['rechazar', n(x)])] as Form,
    }),
    roll: (id, who, reason, formula) => post('/partidas/tirada-tablero', {
      tablero_id: n(id), personaje_id: n(who), objetivo_id: 0, origen_campo: '', modificador_global: 0, incluir_dados: 1, tiradas: `${String(reason).replace(/[:\n]/g, ' ').trim() || 'Tirada'}:${formula}`,
    }),
  },
}
