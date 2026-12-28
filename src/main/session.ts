import type { Session } from 'electron'
import type { Db } from '../core/db'
import { isUmbria, ORIGIN } from './transport'

const KEEP = ['sessionid', 'csrftoken']
interface Saved { name: string; value: string; httpOnly?: boolean }

/**
 * La sesión de Umbría no se escribe en el almacén de cookies del navegador, que en algunos
 * equipos va sin cifrar: allí solo vive en memoria, y la copia duradera está en la base cifrada.
 */
export function guardCookies(ses: Session) {
  ses.webRequest.onHeadersReceived({ urls: ['https://*.comunidadumbria.com/*', 'https://comunidadumbria.com/*'] }, (d, cb) => {
    const h = d.responseHeaders ?? {}
    for (const k of Object.keys(h)) if (k.toLowerCase() === 'set-cookie')
      h[k] = h[k].map((c) => (/max-age=0|expires=[^;]*1970/i.test(c) ? c : c.replace(/;\s*(max-age|expires)=[^;]*/gi, '')))
    cb({ responseHeaders: h })
  })
}
export async function restoreCookies(ses: Session, db: Db) {
  const put = (c: Saved) => ses.cookies.set({ url: ORIGIN, name: c.name, value: c.value, httpOnly: c.httpOnly, secure: true, sameSite: 'lax', path: '/' })
  let generation = 0, detached = false, timer: ReturnType<typeof setTimeout> | undefined
  function cancel() {
    generation++
    clearTimeout(timer)
  }
  async function save() {
    if (detached) return
    const version = ++generation
    const owner = db.kv('user')?.v?.id
    if (!owner) return
    const list = (await ses.cookies.get({ url: ORIGIN })).filter((c) => KEEP.includes(c.name))
    if (version !== generation || owner !== db.kv('user')?.v?.id) return
    db.setKv('pref:cookies', list.map(({ name, value, httpOnly }) => ({ name, value, httpOnly })))
  }
  const disk = (await ses.cookies.get({ url: ORIGIN })).filter((c) => KEEP.includes(c.name))
  const saved = db.kv<Saved[]>('pref:cookies')?.v
  // Los restos de Chromium nunca sustituyen la sesión de la base ni reabren una cuenta cerrada.
  const list = db.kv('user')?.v ? (saved ?? disk) : []
  for (const c of disk) await ses.cookies.remove(ORIGIN, c.name)
  for (const c of list) await put(c)
  await ses.cookies.flushStore()
  await save()
  const changed = (_: unknown, c: Electron.Cookie) => {
    if (KEEP.includes(c.name) && isUmbria(`https://${c.domain?.replace(/^\./, '')}`)) {
      cancel()
      timer = setTimeout(() => save().catch(() => {}), 200)
    }
  }
  ses.cookies.on('changed', changed)
  return {
    save,
    async clear() {
      cancel()
      if (!detached) db.delKv('pref:cookies')
      await ses.clearStorageData({ storages: ['cookies', 'localstorage', 'indexdb', 'serviceworkers', 'cachestorage'] })
      await ses.cookies.flushStore()
    },
    async detach() {
      ses.cookies.off('changed', changed)
      cancel()
      try { await save() } finally { detached = true; cancel() }
    },
  }
}
