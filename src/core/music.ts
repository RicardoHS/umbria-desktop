import { plain } from './html'

/** En algunas respuestas error es un indicador booleano y el motivo está en otra propiedad. */
export function errorText(data: any, fallback: string) {
  for (const value of [data?.mensaje, data?.message, data?.msg, data?.detail, data?.error_description, data?.error?.message, data?.error?.mensaje, data?.error, data?.descripcion]) {
    if (typeof value === 'string' && value.trim() && !/^(?:true|false)$/i.test(value.trim())) return value.trim()
  }
  return fallback
}

export function musicError(path: string, data: any, status: number) {
  if (!path.startsWith('/musica/api/')) return ''
  const library = path.endsWith('/biblioteca'), board = path.startsWith('/musica/api/tablero/')
  if (status < 400 && data && typeof data === 'object' && !data.error && data.success !== false &&
      (library ? Array.isArray(data.playlists) : board ? !!data.estado : !!data.pista)) return ''
  const fallback = board ? (status === 403 ? 'Solo la dirección puede manejar la música del tablero.' : 'No se ha podido leer la música del tablero.') : status === 403 ? (library ? 'Tu cuenta no tiene acceso a la biblioteca de esta partida.' : 'No tienes permiso para escuchar esta pista.')
    : library ? 'No se ha podido abrir la biblioteca de música.' : 'Esta pista no está disponible.'
  return errorText(data, fallback)
}

/** Enlaces ya visibles en los mensajes del usuario. La pista se comprueba al reproducirla. */
export function sharedTracks(rows: { body: string; scene: number; msg: number }[]) {
  const found = new Map<number, { id: number; titulo: string; scene: number; msg: number }>()
  for (const { body, scene, msg } of rows) {
    if (typeof body !== 'string') continue
    for (const m of body.matchAll(/<span\b([^>]*\bdata-pista=["'](\d+)["'][^>]*)>([\s\S]*?)<\/span>/gi)) {
      const id = Number(m[2])
      if (!Number.isSafeInteger(id) || id <= 0 || !/\bumbria-pista\b/.test(m[1]) || found.has(id)) continue
      found.set(id, { id, titulo: plain(m[3]).replace(/\s*·?\s*▶\s*$/, '').trim() || 'Pista ' + id, scene, msg })
    }
  }
  return [...found.values()]
}
