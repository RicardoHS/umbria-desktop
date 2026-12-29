import type { Req } from '../types'
import type { Area } from './index'
import { n } from './util'

type Form = [string, string | number][]
const post = (path: string, form: Form = []): Req => ({ method: 'POST', path, form })
const one = <T extends string>(v: unknown, list: readonly T[]): T => { if (!list.includes(v as T)) throw new Error('Opción no válida'); return v as T }
const many = (field: string, ids: unknown[], max: number): Form => { if (ids.length > max) throw new Error(`Como mucho ${max}.`); return ids.map((x) => [field, n(x)]) }
const bit = (v: unknown) => (v ? '1' : '0')

export const account: Area = {
  get: [
    /^\/usuarios\/(perfil|carne-umbriano|correo)$/,
    /^\/usuarios\/api\/(notas|notificaciones)$/, /^\/usuarios\/api\/(opiniones|elementos|novedades\/historial)\?/, /^\/usuarios\/api\/novedades\/pendientes$/,
    /^\/usuarios\/\d+\/opiniones\?/, /^\/cuenta\/(get-config|fondo-web)$/, /^\/partidas\/api\/get-historial\?/,
    /^\/ficheros\/api\/gestor\?/, /^\/incidencias\/api\/\d+(\?|$)/, /^\/conversaciones\/api\/\d+$/, /^\/yogur\/api\/migraciones\/(activas$|origen\?|destino\?)/,
  ],
  actions: {
    // Preferencias y seguridad
    config: (fields: Record<string, string>) => {
      if (!Object.keys(fields).length || Object.keys(fields).some((k) => !/^[a-z_0-9]+$/.test(k))) throw new Error('Preferencia no válida')
      return post('/cuenta/set-config', [['campos', JSON.stringify(fields)]])
    },
    background: (on: boolean) => post('/cuenta/fondo-web', [['activo', bit(on)]]),
    backgroundImage: (name: string, type: string, data: Uint8Array) => ({ method: 'POST', path: '/cuenta/fondo-web', file: { field: 'imagen', name, type, data } }),
    alert: (participant: number, on: boolean) => post(`/usuarios/api/notificaciones/${n(participant)}`, [['checked', bit(on)]]),
    password: (current: string, next: string, again: string) => post('/cuenta/perfil', [['clave', current], ['new_password1', next], ['new_password2', again]]),
    email: (email: string, password: string) => post('/usuarios/correo', [['email', email], ['clave', password]]),

    // Perfil público
    avatar: (name: string, type: string, data: Uint8Array) => ({ method: 'POST', path: '/subir-fichero', form: [['date', Date.now() / 1000], ['recurso', 'usuarios']], file: { field: 'fichero', name, type, data } }),
    notes: (html: string) => post('/usuarios/api/notas', [['notas', html]]),
    /** Sin `id` afecta a todas las partidas o personajes. */
    show: (kind: string, on: boolean, id?: number) => post('/usuarios/api/elementos', [['tipo', one(kind, ['partidas', 'personajes'])], ['accion', on ? 'mostrar' : 'ocultar'], ...(id ? [['id', n(id)] as [string, number]] : [])]),

    // Opiniones
    opinion: (id: number, action: string) => post(`/usuarios/api/opiniones/${n(id)}`, [['accion', one(action, ['mostrar', 'ocultar', 'borrar'])]]),
    opinionEdit: (id: number, html: string) => post(`/usuarios/api/opiniones/${n(id)}`, [['accion', 'editar'], ['texto', html]]),
    opinionWrite: (user: number, game: number, html: string) => post(`/usuarios/${n(user)}/opiniones`, [['partida', n(game)], ['texto', html]]),

    newsSeen: (date: string, ids: string[]) => {
      if (!/^\d{4}-\d\d-\d\d$/.test(date)) throw new Error('Fecha no válida')
      return { method: 'POST', path: '/usuarios/api/novedades/vistas', json: { fecha: date, ids } }
    },

    // Ficheros
    files: (action: string, folder: number, x: { titulo?: string; destino?: number; elementos?: { id: number; tipo: string }[] }) => ({
      method: 'POST', path: '/ficheros/api/gestor',
      json: {
        accion: one(action, ['crear', 'renombrar', 'mover', 'borrar']), carpeta: n(folder),
        ...(x.titulo !== undefined && { titulo: x.titulo }), ...(x.destino !== undefined && { destino: n(x.destino) }),
        ...(x.elementos?.length && { elementos: x.elementos.map((e) => ({ id: n(e.id), tipo: one(e.tipo, ['fichero', 'carpeta']) })) }),
      },
    }),
    /** Lo pegado no trae un nombre útil: la web pide entonces un título. */
    upload: (name: string, type: string, data: Uint8Array, title?: string) => ({ method: 'POST', path: '/ficheros/subir-imagen', form: title ? [['origen', 'portapapeles'], ['titulo', title]] : [], file: { field: 'imagen', name, type, data } }),

    // Mensajes privados con archivos: se suben antes y se envían sus números.
    pmSend: (subject: string, to: number[], html: string, files: number[]) => post('/mensajeria/api/enviar', [['asunto', String(subject)], ...many('destinatarios', to, 20), ['texto', html], ...many('adjuntos', files, 50)]),
    pmReply: (conversation: number, to: number[], html: string, files: number[], message?: number) => post('/mensajeria/api/responder', [['conversacion', n(conversation)], ...many('destinatarios', to, 100), ['texto', html], ...(message ? [['mensaje', n(message)] as [string, number]] : []), ...many('adjuntos', files, 50)]),

    // Incidencias
    ticket: (id: number, fields: Record<string, string | number>) => {
      one(fields.accion, ['modificar', 'set-estado', 'set-revisada', 'set-seguimiento', 'asignar', 'desunificar'])
      return post(`/incidencias/api/${n(id)}`, Object.entries(fields))
    },
    /** Sin principal, la web crea una en blanco. Contesta con el número de la principal. */
    ticketMerge: (id: number, main = 0) => post(`/incidencias/api/${n(id)}`, [['accion', 'unificar'], ...(main ? [['destino', 'existente'], ['principal_id', n(main)]] as [string, string | number][] : [['destino', 'nueva']] as [string, string][])]),
    ticketRead: (id: number) => ({ method: 'DELETE', path: `/incidencias/api/${n(id)}/read` }),
    comment: (conversation: number, html: string, id = 0) => post(`/conversaciones/api/${n(conversation)}`, [['accion', 'save'], ['texto', html], ['comentario_id', n(id)]]),
    commentDelete: (conversation: number, id: number) => post(`/conversaciones/api/${n(conversation)}`, [['accion', 'delete'], ['comentario_id', n(id)]]),

    // Partidas de la web antigua
    migrate: (source: string, id: number) => { if (!/^[\w-]{1,20}$/.test(String(source))) throw new Error('Origen no válido'); return post(`/yogur/api/migraciones/reservar/${source}/${n(id)}`) },
    migrateAccept: (id: number) => post(`/yogur/api/migraciones/aceptar/${n(id)}`),
    migrateDelete: (id: number) => post(`/yogur/api/migraciones/borrar/${n(id)}`),
  },
}
