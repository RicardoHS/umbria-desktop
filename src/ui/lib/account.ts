import { onScopeDispose, ref, shallowRef, watch, type Ref } from 'vue'
import { act, api, on, shell } from './api'
import { open, openUrl } from './store'
import { abs } from './sanitize'
import { debounce } from './util'

// ---------- secciones ----------
/** Las cuatro que tienen dirección propia en la web conservan su nombre, para poder abrirlas en el navegador. */
export const SECTIONS = [
  { k: 'panel', t: 'Mis partidas', i: 'book' }, { k: 'historial', t: 'Historial', i: 'clock' }, { k: 'perfil', t: 'Perfil público', i: 'user' }, { k: 'opiniones', t: 'Opiniones', i: 'star' },
  { k: 'preferencias', t: 'Preferencias', i: 'gear' }, { k: 'avisos', t: 'Avisos por correo', i: 'mail' }, { k: 'seguridad', t: 'Correo y contraseña', i: 'check' },
  { k: 'files', t: 'Ficheros', i: 'image' }, { k: 'tickets', t: 'Incidencias', i: 'mark' }, { k: 'carne-umbriano', t: 'Carné umbriano', i: 'cards' }, { k: 'novedades', t: 'Novedades de la web', i: 'spark' }, { k: 'migracion', t: 'Partidas de la Yogur', i: 'down' },
] as const
export type Section = (typeof SECTIONS)[number]['k']
const ALIAS: Record<string, Section> = { ficheros: 'files', incidencias: 'tickets', profile: 'perfil', prefs: 'preferencias', preferences: 'preferencias', notifications: 'avisos', publico: 'perfil', juego: 'perfil', history: 'historial', carnet: 'carne-umbriano', news: 'novedades', security: 'seguridad' }
/** `tickets:915` abre además esa incidencia. */
export function parseSection(q?: string): { k: Section; id: number } {
  const [name, id] = (q ?? '').split(':'), k = ALIAS[name] ?? SECTIONS.find((s) => s.k === name)?.k ?? 'panel'
  return { k, id: Number(id) || 0 }
}

// ---------- lectura ----------
const state = new Map<string, 'ok' | 'old'>()
/** Después de escribir, la copia guardada de esas rutas ya no vale. */
export const forget = (prefix: string) => { for (const k of state.keys()) if (k.startsWith(prefix)) state.set(k, 'old') }
/**
 * Lectura con caché larga. La primera vez de cada sesión se comprueba con el servidor, porque
 * el dato pudo cambiarse en la web; después solo se repite si caduca o si lo ha cambiado esta vista.
 */
export function useData<T = any>(path: () => string | null, maxAge = 1_800_000) {
  const data = shallowRef<T | null>(null) as Ref<T | null>, error = ref(''), loading = ref(false)
  let off = () => {}, now = ''
  async function load(force = false) {
    off()
    const p = (now = path() ?? '')
    error.value = ''
    if (!p) { data.value = null; return }
    loading.value = true
    const seen = state.get(p)
    off = on(`kv:${p}`, (v) => { data.value = v })
    try {
      const v = force || seen === 'old' ? await api.fresh(p) : (await api.cached(p, seen ? maxAge : 0)).data
      state.set(p, 'ok')
      if (now === p) data.value = v
    } catch (e: any) { if (now === p) error.value = e.message } finally { if (now === p) loading.value = false }
  }
  onScopeDispose(() => off())
  return { data, error, loading, load }
}

/** Lo que se está escribiendo se guarda en el equipo: ni un fallo ni cerrar la pestaña lo pierden. */
export function useDraft<T>(name: string, blank: () => T) {
  const v = ref(blank()) as Ref<T>, key = `account:${name}`
  let pending = false, quiet = false
  const put = () => { pending = false; api.setPref(key, v.value).catch(() => {}) }, later = debounce(put, 400)
  const ready = api.pref(key).then((x) => { if (x !== null && !pending) { quiet = true; v.value = x; quiet = false } }).catch(() => {})
  watch(v, () => { if (!quiet) { pending = true; later() } }, { deep: true, flush: 'sync' })
  onScopeDispose(() => { if (pending) { later.cancel(); put() } })
  const clear = () => { later.cancel(); pending = false; quiet = true; v.value = blank(); quiet = false; return api.setPref(key, null) }
  return { v, clear, ready }
}

// ---------- páginas de la web ----------
const doc = (html: string) => new DOMParser().parseFromString(html, 'text/html')
const squash = (s?: string | null) => (s ?? '').replace(/\s+/g, ' ').trim()
export interface Me { avatar: string; card: string; active: boolean; limit: string; rank: string }
export function parseMe(html: string): Me {
  const d = doc(html), c = d.querySelector('.estado-carne__icono')
  return { avatar: d.querySelector('user-profile')?.getAttribute('user_avatar') ?? '', card: squash(c?.getAttribute('title')), active: !!c && !c.classList.contains('estado-carne__icono--inactivo'), limit: squash(d.querySelector('.estado-carne__limite')?.textContent), rank: squash(d.querySelector('.user-rank')?.textContent) }
}
/** Tarjetas informativas del carné. Se quitan los botones de compra: el pago se hace en el navegador. */
export function parseCard(html: string) {
  const root = doc(html).querySelector('#panel-usuario')
  return [...(root?.querySelectorAll('.card') ?? [])].map((c) => {
    c.querySelectorAll('button, form, .modal, script').forEach((x) => x.remove())
    return { title: squash(c.querySelector('.card-header')?.textContent), html: c.querySelector('.card-body')?.innerHTML ?? '' }
  })
}
/** La web oculta las direcciones de correo a los robots: el primer byte es la clave del resto. */
export function cfEmail(hex: string) {
  const b = (hex.match(/../g) ?? []).map((x) => parseInt(x, 16))
  return b.slice(1).map((x) => String.fromCharCode(x ^ b[0])).join('')
}
export const parseEmail = (html: string) => { const e = doc(html).querySelector('.baja-cuenta__tarjeta [data-cfemail]'); return e ? cfEmail(e.getAttribute('data-cfemail')!) : '' }
/** Los formularios de contraseña y correo responden con la misma página: con un aviso si algo falla. */
export function formResult(html: unknown, field: string): { ok: boolean; message: string } {
  if (typeof html !== 'string' || !html) return { ok: true, message: '' }
  const box = doc(html).querySelector('.baja-cuenta__tarjeta')
  const bad = squash([...(box?.querySelectorAll('.baja-cuenta__error, .errorlist') ?? [])].map((x) => x.textContent).join(' '))
  if (bad) return { ok: false, message: bad }
  if (box?.querySelector(`[name="${field}"]`)) return { ok: false, message: 'La web no ha confirmado el cambio.' }
  return { ok: true, message: squash(box?.querySelector('p')?.textContent) }
}

// ---------- preferencias ----------
export const PREFS: { k: string; t: string; h: string; inverse?: boolean }[] = [
  { k: 'dark_mode', t: 'Modo oscuro', h: 'Las páginas de la web se ven con fondo oscuro. El tema de esta aplicación se elige en Ajustes.' },
  { k: 'disable_3d_dice_rolls', t: 'Dados 3D animados', h: 'Una animación al recibir una tirada. El resultado siempre lo decide el servidor.', inverse: true },
  { k: 'rolls_collapsed', t: 'Tiradas plegadas', h: 'Las tiradas aparecen plegadas en todas tus partidas.' },
  { k: 'disable_game_backgrounds', t: 'Ocultar los fondos de las partidas', h: 'No verás los fondos que suban los directores.' },
  { k: 'disable_character_backgrounds', t: 'Ocultar los fondos de las fichas', h: 'También en la biblioteca y en las vistas previas.' },
  { k: 'panel_left', t: 'Panel de datos a la izquierda', h: 'Personajes, anexos y demás, a la izquierda de la escena.' },
]
export const isOn = (prefs: Record<string, any> | null, k: string) => { const v = prefs?.[k]; return !!v && v !== '0' }
export const STOP_DAYS = { key: 'panel_novedades_parada_dias', min: 1, max: 365, def: 15 }
export const days = (v: unknown) => { const s = String(v ?? '').trim(), x = Number(s); return /^\d+$/.test(s) && x >= STOP_DAYS.min && x <= STOP_DAYS.max ? x : null }

/** Los cambios seguidos se juntan en una sola petición; si falla, cada interruptor vuelve a su sitio. */
export function useConfig() {
  const conf = useData<Record<string, any>>(() => '/cuenta/get-config'), failed = ref(''), saving = ref(false)
  let next: Record<string, string> = {}, before: Record<string, any> = {}
  async function flush() {
    later.cancel()
    const sent = next, old = before
    next = {}; before = {}
    if (!Object.keys(sent).length) return
    saving.value = true
    try { await act('account.config', sent) } catch (e: any) {
      failed.value = e.message
      const now = { ...conf.data.value }
      for (const k of Object.keys(sent)) if (now[k] === sent[k]) now[k] = old[k]
      conf.data.value = now
    } finally { saving.value = false; forget('/cuenta/get-config') }
  }
  const later = debounce(flush, 600)
  const set = (k: string, v: boolean | string) => {
    const x = typeof v === 'string' ? v : v ? '1' : '0'
    failed.value = ''
    if (!(k in before)) before[k] = conf.data.value?.[k]
    next[k] = x; conf.data.value = { ...conf.data.value, [k]: x }; later()
  }
  onScopeDispose(flush)
  return { ...conf, failed, saving, set, flush }
}

// ---------- ficheros ----------
export interface Folder { id: number; titulo: string; padre?: number | null }
export interface FileRow { id: number; tipo: 'fichero' | 'carpeta'; titulo?: string; nombre?: string; formato?: string; bytes?: number | null; kbs?: number; fecha?: string; miniatura?: string; url?: string; abrir?: string; descargar?: string; vacia?: boolean; ubicacion_incoherente?: boolean }
const num = new Intl.NumberFormat('es', { maximumFractionDigits: 1 })
export function size(bytes: number) { const u = ['B', 'KB', 'MB', 'GB', 'TB']; let i = 0; while (bytes >= 1024 && i < u.length - 1) { bytes /= 1024; i++ } return `${num.format(bytes)} ${u[i]}` }
export const fileName = (f: FileRow) => f.titulo || f.nombre || 'Sin título'
/** Carpetas en orden de árbol. `skip` deja fuera una rama: una carpeta no cabe dentro de sí misma. */
export function tree(list: Folder[], skip: number[] = []): (Folder & { level: number })[] {
  const kids = new Map<number, Folder[]>(), out: (Folder & { level: number })[] = [], seen = new Set(skip)
  for (const f of list) kids.set(f.padre || 0, [...(kids.get(f.padre || 0) ?? []), f])
  const walk = (f: Folder, level: number) => { if (seen.has(f.id)) return; seen.add(f.id); out.push({ ...f, level }); for (const c of kids.get(f.id) ?? []) walk(c, level + 1) }
  walk({ id: 0, titulo: 'Mis ficheros' }, 0)
  return out
}
export function trail(list: Folder[], id: number): Folder[] {
  const out: Folder[] = [], seen = new Set<number>()
  for (let f = list.find((x) => x.id === id); f && !seen.has(f.id); f = list.find((x) => x.id === f!.padre)) { out.unshift(f); seen.add(f.id) }
  return [{ id: 0, titulo: 'Mis ficheros' }, ...out]
}

// ---------- incidencias ----------
export const AREAS: Record<string, string> = { NA: 'Sin asignar', AUT: 'Autorol', CAR: 'Carné', FIC: 'Fichas', FOR: 'Foros', INC: 'Incidencias', MIG: 'Migración', NOT: 'Notificaciones', OTR: 'Otros', PAR: 'Partidas', TAB: 'Tableros', TIR: 'Tiradas', USU: 'Usuarios' }
export interface TicketDraft { titulo: string; texto: string; seccion: string; privada: boolean; sugerencia: boolean; tipo: string; prioridad: string; capataz: string }
export const blankTicket = (sugerencia = false): TicketDraft => ({ titulo: '', texto: '', seccion: 'NA', privada: false, sugerencia, tipo: 'T', prioridad: sugerencia ? '0' : '1', capataz: '0' })
export const ticketDraft = (t: any): TicketDraft => ({ titulo: t.titulo ?? '', texto: t.texto ?? '', seccion: t.seccion_codigo || 'NA', privada: !!t.privada, sugerencia: Number(t.prioridad_codigo) === 0, tipo: t.tipo || 'T', prioridad: String(t.prioridad_codigo), capataz: String(t.capataz_id || 0) })
/** Prioridad y responsable solo los envía quien administra. */
export function ticketFields(d: TicketDraft, admin: boolean, isNew: boolean): Record<string, string> {
  return {
    accion: 'modificar', titulo: d.titulo.trim(), texto: d.texto, seccion: d.seccion, privada: String(d.privada), tipo: d.tipo, ...(isNew && { ruta_origen: '' }),
    ...(admin && { prioridad: d.prioridad, capataz_id: d.capataz }), sugerencia: String(admin ? d.prioridad === '0' : d.sugerencia),
  }
}
export const isOpenTicket = (t: any) => ['A', 'R'].includes(t.estado_codigo)
export function ticketsUrl(f: { find: string; id: string; tipo: string; seccion: string; mostrar: string; capataz: string; grupo: string; bloque: string; pagina: number }) {
  return `/incidencias/api/0?${new URLSearchParams({ id: f.id, titulo: f.find.trim(), tipo: f.tipo, seccion: f.seccion, mostrar: f.mostrar, capataz: f.capataz, grupo: f.grupo, bloque: f.bloque, pagina: String(f.pagina) })}`
}

// ---------- varios ----------
/** Enlaces dentro de textos ajenos: lo de Umbría se abre aquí y lo demás en el navegador. */
export function follow(e: MouseEvent) {
  const a = (e.target as HTMLElement).closest('a')
  if (!a?.href) return
  e.preventDefault()
  const u = new URL(a.href), t = /^\/incidencias\/ver\/(\d+)/.exec(u.pathname)?.[1] ?? (u.pathname.startsWith('/usuarios/panel') ? u.searchParams.get('incidencia') : null)
  if (!/(^|\.)comunidadumbria\.com$/.test(u.hostname)) return void shell('external', a.href)
  if (t) open({ kind: 'account', q: `tickets:${t}`, title: 'Área privada' })
  else openUrl(a.href, a.textContent?.trim())
}
export const bytes = async (f: File) => new Uint8Array(await f.arrayBuffer())
export const longDate = (d: string) => new Intl.DateTimeFormat('es', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`))
/** Igual que en la web: la imagen que falta se cambia por el logotipo. */
export const noImage = (e: Event) => { const i = e.target as HTMLImageElement, logo = abs('/static/assets/images/umbria-logo.png'); if (i.src !== logo) i.src = logo }
