/** Traduce una dirección de la web a la vista propia que la enseña. Sin DOM ni Vue: lo usan la interfaz y el proceso principal. */
export const SITE = 'https://www.comunidadumbria.com'
export const isSite = (href: string) => { try { return /(^|\.)comunidadumbria\.com$/.test(new URL(href, SITE).hostname) } catch { return false } }

export interface Place { kind: string; title: string; game?: number; scene?: number; topic?: number; message?: number; ref?: string | number; q?: string; url?: string }

export function route(href: string, title = ''): Place {
  const u = new URL(href, SITE), p = u.pathname.replace(/\/{2,}/g, '/'), g = (k: string) => u.searchParams.get(k)
  // _web fuerza la página original para lo que aún no tiene vista propia.
  if (u.searchParams.has('_web')) { u.searchParams.delete('_web'); return { kind: 'web', url: u.href, title: title || 'Umbría' } }
  const num = (re: RegExp) => Number(re.exec(p)?.[1] ?? 0)
  let m: any
  if ((m = num(/^\/partidas\/escena\/(\d+)/))) {
    const at = Number(g('message_id') ?? /(\d{4,})/.exec(u.hash)?.[1] ?? 0)
    return { kind: 'scene', scene: m, title: title || 'Escena', ...(at ? { message: at } : {}) }
  }
  if ((m = num(/^\/partidas\/mensaje\/(\d+)/))) return { kind: 'message', message: m, title }
  if ((m = num(/^\/partidas\/jugar\/(\d+)/))) return { kind: 'game', game: m, title: title || 'Partida' }
  if ((m = num(/^\/partidas\/exportar\/(\d+)/))) return { kind: 'export', game: m, title: title || 'Exportar' }
  if ((m = num(/^\/foro\/tema\/(\d+)/))) return { kind: 'topic', topic: m, title: title || 'Tema' }
  if (/^\/foro\/?$/.test(p) && !u.search) return { kind: 'forum', title: 'Foro' }
  if (/^\/mensajeria/.test(p)) return { kind: 'inbox', title: 'Mensajes' }
  if ((m = num(/^\/tableros3?\/mostrar\/(\d+)/))) return { kind: 'board', ref: m, title: title || 'Tablero' }
  if ((m = num(/^\/partidas\/configurar-partida\/(\d+)/))) return { kind: 'config', game: m, q: g('paso') ?? undefined, title: title || 'Configurar partida' }
  if ((m = num(/^\/partidas\/(\d+)/))) return { kind: 'gameinfo', ref: m, title: title || 'Partida' }
  if ((m = num(/^\/autorol\/jugar\/(\d+)/))) return { kind: 'autoplay', ref: m, title: title || 'Autorol' }
  if ((m = /^\/autorol\/editor\/(\d+)/.exec(p))) return { kind: 'autoedit', ref: +m[1], title: title || 'Editor de Autorol' }
  if (/^\/autorol(\/(detalle\/.*|certamen|tutoriales))?\/?$/.test(p)) return { kind: 'autorol', ref: p === '/autorol' || p === '/autorol/' ? undefined : p, title: title || 'Autorol' }
  if (/^\/mazos\//.test(p)) return { kind: 'decks', title: 'Barajas' }
  if (/^\/personajes\/(listado-fichas|biblioteca)/.test(p)) return { kind: 'sheets', q: p.includes('biblioteca') ? 'library' : 'models', title: 'Fichas y biblioteca' }
  if ((m = num(/^\/incidencias\/ver\/(\d+)/) || (p.startsWith('/usuarios/panel') && Number(g('incidencia'))))) return { kind: 'account', q: `tickets:${m}`, title: 'Área privada' }
  if (p.startsWith('/usuarios/panel') && (m = ({ ficheros: 'files', historial: 'historial', incidencias: 'tickets' } as any)[g('seccion') ?? ''])) return { kind: 'account', q: m, title: 'Área privada' }
  if (/^\/(usuarios\/correo|cuenta\/perfil)/.test(p)) return { kind: 'account', q: 'seguridad', title: 'Área privada' }
  if ((m = /^\/partidas\/(yogur-[^/]+)/.exec(p))) return { kind: 'gameinfo', ref: m[1], title: title || 'Partida' }
  if ((m = /^\/usuarios\/(panel|perfil|novedades|carne-umbriano)\/?$/.exec(p))) return { kind: 'account', q: m[1], title: 'Área privada' }
  if (/^\/usuarios\/?/.test(p) && !/^\/usuarios\/(cerrar|login|alta|api|baja)/.test(p)) return { kind: 'user', ref: p, title: title || 'Usuarios' }
  if (/^\/(noticias|articulos|libros|comics|peliculas|series|videojuegos|reglamentos|eventos|contacto)(\/|$)/.test(p)) return { kind: 'read', ref: p + u.search, title: title || 'Umbría' }
  if (/^\/partidas\/?$/.test(p)) return { kind: 'finder', title: 'Buscar partida' }
  if ((m = num(/^\/chats\/partida\/(\d+)/))) return { kind: 'chat', game: m, title: 'Chat' }
  if (/^\/chats\/general\/?$/.test(p)) return { kind: 'chat', title: 'Chat general' }
  if (p === '/' && !u.search) return { kind: 'home', title: 'Inicio' }
  return { kind: 'web', url: u.href, title: title || p.split('/').filter(Boolean).slice(0, 2).join(' · ') || 'Umbría' }
}
