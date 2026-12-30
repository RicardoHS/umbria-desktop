import type { Req } from '../types'
import type { Area } from './index'
import { n } from './util'

type Form = [string, string | number][]
const post = (path: string, form: Form = []): Req => ({ method: 'POST', path, form })
const str = (v: unknown, max = 100_000) => String(v ?? '').slice(0, max)

export const read: Area = {
  get: [
    /^\/(noticias|articulos|libros|comics|peliculas|series|videojuegos)(\/\d+)?\/?(\?|$)/,
    /^\/reglamentos\/?(\?|$)/, /^\/reglamentos\/(online|detalle\/\d+|[A-Z!]|%C3%91|0-9)\/?(\?|$)/, /^\/reglamentos\/fichas\/\d+\?page=\d+$/,
    /^\/eventos\/\d+\/?$/, /^\/contacto\/?$/, /^\/partidas\/(\d+|yogur-[\w-]+)$/,
    /^\/usuarios\/(\d+\/)?$/, /^\/usuarios\/api\/listado(\?|$)/, /^\/usuarios\/\d+\/opiniones\?pagina=\d+$/, /^\/usuarios\/\d+\/elementos\?tipo=(partidas|personajes)&pagina=\d+$/,
    /^\/red-social\/pagina\/\d+\/\d+$/, /^\/red-social\/api\/publicacion\/\d+$/, /^\/red-social\/formulario-respuesta\/\d+\/\d+$/,
    /^\/foro\/api\/(partidas|articulos)\/\d+\/debate\?pagina=\d+$/, /^\/foro\/api\/mensajes\/\d+\/reacciones$/, /^\/partidas\/api\/escenas-silenciadas$/,
  ],
  actions: {
    /** Que una escena salga o no entre las que esperan respuesta. Vale también para la web. */
    hideScene: (scene, on) => post(`/partidas/api/escenas-silenciadas/${n(scene)}/${on ? 'silenciar' : 'mostrar'}`),
    // Comentarios de noticias, artículos y reseñas. Con `id` se edita uno propio.
    comment: (forum, title, html, id = 0) => post('/red-social/publicar', [['foro_id', n(forum)], ...((id ? [['publicacion_id', n(id)]] : []) as Form), ['titulo', str(title, 250)], ['texto', str(html)]]),
    reply: (forum, thread, html, id = 0) => post('/red-social/responder', [['foro_id', n(forum)], ['publicacion_id', n(thread)], ['respuesta_id', n(id)], ['texto', str(html)]]),
    dropComment: (id) => post(`/red-social/api/publicacion/borrar/${n(id)}`),
    dropReply: (id) => post(`/red-social/borrar-respuesta/${n(id)}`),
    /** Primer mensaje del debate de una partida o artículo; los siguientes son respuestas normales del foro. */
    debate: (kind, id, html, key) => post(`/foro/api/${kind === 'articulos' ? 'articulos' : 'partidas'}/${n(id)}/mensajes`, [['contenido_html', str(html)], ['clave_envio', str(key, 80)]]),
    ask: (game, type, subject, html) => post(`/partidas/pedir/${n(game)}`, [['tipo', type === 'vip' ? 'vip' : 'plaza'], ['asunto', str(subject, 200)], ['texto', str(html)]]),
    leave: (game, reason, never) => post(`/partidas/abandonar/${n(game)}`, [['motivo', str(reason, 5000)], ['no_reclutar', never ? '1' : '0']]),
    /** Sin usuario, quita la marca propia de «no me recluten»; con él, la dirección quita la de otra persona. */
    allow: (game, user = 0) => post(`/partidas/permitir-reclutar/${n(game)}`, user ? [['usuario_id', n(user)]] : []),
    opine: (user, game, html) => post(`/usuarios/${n(user)}/opiniones`, [['partida', n(game)], ['texto', str(html)]]),
    editOpinion: (id, html) => post(`/usuarios/api/opiniones/${n(id)}`, [['accion', 'editar'], ['texto', str(html)]]),
    dropOpinion: (id) => post(`/usuarios/api/opiniones/${n(id)}`, [['accion', 'borrar']]),
    contact: (f) => post('/contacto', [['email', str(f?.email, 250)], ['asunto', str(f?.asunto, 250)], ['texto', str(f?.texto)], ['antispam', str(f?.antispam, 30)]]),
  },
}
