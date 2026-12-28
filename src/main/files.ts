import { app, BrowserWindow, dialog, net, session } from 'electron'
import { writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { isUmbria, ORIGIN } from './transport'

/** Guardar lo que la interfaz genera. La ruta la elige siempre la persona en el diálogo del sistema. */
async function choose(win: BrowserWindow, name: string, ext: 'epub' | 'pdf') {
  const r = await dialog.showSaveDialog(win, { defaultPath: join(app.getPath('documents'), basename(name)), filters: [{ name: ext.toUpperCase(), extensions: [ext] }] })
  return r.canceled || !r.filePath ? '' : r.filePath.toLowerCase().endsWith(`.${ext}`) ? r.filePath : `${r.filePath}.${ext}`
}
export async function saveEpub(win: BrowserWindow, name: string, data: Uint8Array) {
  const path = await choose(win, name, 'epub')
  if (path) await writeFile(path, data)
  return !!path
}

/** Un punto transparente: una imagen que ya no existe no debe dejar un recuadro roto en el papel. */
const BLANK = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64')
let page = ''
const PRINT = 'umbria:print'
/** El libro se compone en una ventana oculta sin guiones, sin acceso al sistema y con una sesión que no guarda nada. */
export async function savePdf(win: BrowserWindow, name: string, html: string, size: 'A4' | 'A5') {
  if (page) throw new Error('Ya se está preparando otro PDF.')
  const path = await choose(win, name, 'pdf')
  if (!path) return false
  page = html.replace(/<img src="(https:[^"]*)"/g, (_, u) => `<img src="app://print/image?u=${encodeURIComponent(u.replace(/&amp;/g, '&'))}"`)
  // De tres en tres, y cada imagen una sola vez aunque salga en cien mensajes.
  const images = new Map<string, Promise<Response>>(), free: (() => void)[] = []
  let busy = 0
  const get = async (u: string) => {
    if (busy >= 3) await new Promise<void>((r) => free.push(r))
    busy++
    try { const r = await fetchImage(u).catch(() => null); return r ? new Response(r.data as BodyInit, { headers: { 'Content-Type': r.type } }) : new Response(BLANK, { headers: { 'Content-Type': 'image/gif' } }) } finally { busy--; free.shift()?.() }
  }
  const ses = session.fromPartition(PRINT)
  if (ses.protocol.isProtocolHandled('app')) ses.protocol.unhandle('app')
  ses.protocol.handle('app', async (req) => {
    const u = new URL(req.url).searchParams.get('u')
    if (u) { if (!images.has(u)) images.set(u, get(u)); return (await images.get(u)!).clone() }
    return new Response(page, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': "default-src 'none'; img-src app: data:; style-src 'unsafe-inline'" } })
  })
  const w = new BrowserWindow({ show: false, webPreferences: { session: ses, javascript: false, sandbox: true, contextIsolation: true } })
  try {
    w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    // Una imagen que no contesta no puede dejar el libro sin hacer.
    await Promise.race([w.loadURL('app://print/'), new Promise((r) => setTimeout(r, 120_000))])
    await writeFile(path, await w.webContents.printToPDF({ pageSize: size, preferCSSPageSize: true, printBackground: true, generateTaggedPDF: true, generateDocumentOutline: true }))
    return true
  } finally { page = ''; w.destroy() }
}

const MAX = 12 * 2 ** 20
/** Una imagen para meterla en el EPUB. */
export async function fetchImage(url: string) {
  if (!/^https:\/\//.test(url)) return null
  const r = await net.fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(20_000) }), type = (r.headers.get('content-type') ?? '').split(';')[0].trim()
  if (!r.ok || !type.startsWith('image/') || Number(r.headers.get('content-length') ?? 0) > MAX) return null
  const data = new Uint8Array(await r.arrayBuffer())
  return data.length > MAX ? null : { type, data }
}

/** Lo que la interfaz puede descargar con la sesión iniciada. Ninguna de estas direcciones cambia nada en la web. */
const FILES = [/^\/autorol\/api\/exportar\/(pdf|epub)\/\d+$/, /^\/(ficheros|mensajeria|static|media)\/[^?]*$/]
const CHANGES = /\/(borrar|eliminar|quitar|leer|archivar|papelera|vaciar|subir|enviar)[\w-]*(\/|$)/i
export function downloadUrl(path: string) {
  const u = new URL(path, ORIGIN)
  if (!isUmbria(u.href) || !FILES.some((r) => r.test(u.pathname)) || CHANGES.test(u.pathname)) throw new Error('Ese archivo no se puede descargar desde aquí.')
  return u.href
}
export const safeName = (name: string) => basename(name.replace(/[\\/:*?"<>|\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').trim()).replace(/^\.+/, '').slice(0, 150) || 'archivo'
const LARGEST = 250 * 2 ** 20
/** Descarga un archivo de la web y lo guarda donde diga la persona. Se comprueba antes de preguntar dónde. */
export async function saveDownload(win: BrowserWindow, partition: string, path: string, name: string) {
  const url = downloadUrl(path)
  let res: Response
  try { res = await session.fromPartition(partition).fetch(url, { credentials: 'include', cache: 'no-store', signal: AbortSignal.timeout(180_000) }) } catch (e: any) {
    throw new Error(e?.name === 'TimeoutError' ? 'La web tarda demasiado en preparar el archivo.' : 'Sin conexión con Comunidad Umbría.')
  }
  // Una sesión caducada o un permiso que falta llegan como una página normal.
  const page = /^text\/html/i.test(res.headers.get('content-type') ?? '') && !/^attachment/i.test(res.headers.get('content-disposition') ?? '')
  if (!res.ok || page) throw new Error(res.status === 404 ? 'El archivo ya no está en la web.' : `La web no ha entregado el archivo${res.ok ? '' : ` (${res.status})`}.`)
  if (Number(res.headers.get('content-length') ?? 0) > LARGEST) throw new Error('El archivo es demasiado grande para descargarlo aquí.')
  const data = new Uint8Array(await res.arrayBuffer())
  const r = await dialog.showSaveDialog(win, { defaultPath: join(app.getPath('downloads'), safeName(name)) })
  if (r.canceled || !r.filePath) return false
  await writeFile(r.filePath, data)
  return true
}
