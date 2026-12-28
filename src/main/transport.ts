import type { Session } from 'electron'
import type { Req, Res, Transport, UploadFile } from '../core/types'

export const ORIGIN = 'https://www.comunidadumbria.com'
export const isUmbria = (url: string) => {
  try {
    const u = new URL(url)
    return u.protocol === 'https:' && (u.hostname === 'comunidadumbria.com' || u.hostname.endsWith('.comunidadumbria.com'))
  } catch { return false }
}

function multipart(files: UploadFile[], form: [string, string | number][]) {
  const b = `----form${crypto.randomUUID()}`, q = (s: string) => s.replace(/["\r\n]/g, '_')
  const parts: (string | Uint8Array)[] = []
  for (const [k, v] of form) parts.push(`--${b}\r\nContent-Disposition: form-data; name="${q(k)}"\r\n\r\n${v}\r\n`)
  for (const f of files) parts.push(`--${b}\r\nContent-Disposition: form-data; name="${q(f.field)}"; filename="${q(f.name)}"\r\nContent-Type: ${q(f.type)}\r\n\r\n`, f.data, '\r\n')
  parts.push(`--${b}--\r\n`)
  return { body: new Uint8Array(Buffer.concat(parts.map((p) => Buffer.from(p as any)))), type: `multipart/form-data; boundary=${b}` }
}

/** Buscar en los textos del servidor tarda mucho más que lo demás, y subir un archivo depende de la conexión. */
export const patience = (r: Req) => (r.file || r.files?.length || /^\/partidas\/(api\/buscar-partida\/|buscar-texto\b)/.test(r.path) ? 120_000 : 30_000)

/** Peticiones con la misma sesión (cookies) que las páginas incrustadas. */
export function electronTransport(ses: Session): Transport {
  // Django comprueba Origin y Referer en los POST; Chromium no deja fijarlos desde fetch.
  ses.webRequest.onBeforeSendHeaders({ urls: [`${ORIGIN}/*`] }, (d, cb) => {
    const h = d.requestHeaders
    // Sin webContents, la petición la ha hecho la propia aplicación y no una página incrustada.
    if (d.webContentsId === undefined) {
      h['Origin'] = ORIGIN
      h['Referer'] = `${ORIGIN}/`
    }
    cb({ requestHeaders: h })
  })
  return async (r: Req, signal): Promise<Res> => {
    const url = new URL(r.path, ORIGIN)
    if (url.origin !== ORIGIN) throw new Error('Destino no permitido')
    const method = r.method ?? 'GET'
    const headers: Record<string, string> = {}
    let body: any
    if (method !== 'GET') {
      const [c] = await ses.cookies.get({ url: ORIGIN, name: 'csrftoken' })
      if (c) headers['X-CSRFToken'] = c.value
      if (r.json !== undefined) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(r.json) }
      else if (r.file || r.files?.length) { const m = multipart([...(r.file ? [r.file] : []), ...(r.files ?? [])], r.form ?? []); headers['Content-Type'] = m.type; body = m.body }
      else { headers['Content-Type'] = 'application/x-www-form-urlencoded'; body = new URLSearchParams((r.form ?? []).map(([k, v]) => [k, String(v)])).toString() }
    }
    let res: Response
    try {
      res = await ses.fetch(url.href, { method, headers, body, credentials: 'include', cache: 'no-store', signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(patience(r))]) : AbortSignal.timeout(patience(r)) })
    } catch (e: any) {
      throw new Error(e?.name === 'TimeoutError' ? 'La web tarda demasiado en responder.' : 'Sin conexión con Comunidad Umbría.')
    }
    return { status: res.status, body: await res.text(), headers: { ...Object.fromEntries(res.headers), 'x-final-url': res.url } }
  }
}
