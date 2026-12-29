import type { Entry } from '../../core/wiki'
import { loadShelf } from './reading'
import { computed, onScopeDispose, reactive, ref, shallowRef, type Ref } from 'vue'
import type { Draft, Game } from '../../core/types'
import { ALERTS, type Alerts } from '../../core/alerts'
import { api, on, shell } from './api'
import { followClosed } from './closed'
import { loadLook } from './look'
import { isSite, route, SITE } from './route'

export type Kind = 'home' | 'game' | 'scene' | 'search' | 'inbox' | 'forum' | 'topic' | 'finder' | 'chat' | 'web' | 'settings' | 'explore'
  | 'account' | 'config' | 'sheets' | 'combat' | 'decks' | 'annex' | 'board' | 'autorol' | 'autoplay' | 'autoedit' | 'read' | 'user' | 'gameinfo' | 'wiki' | 'export'
export interface Tab { id: string; kind: Kind; title: string; game?: number; scene?: number; page?: number; message?: number; fraction?: number; url?: string; topic?: number; q?: string; at?: number; /** Identificador o ruta propia de la vista (combate, tablero, historia, artículo…). */ ref?: string | number
  /** Lado de la ventana cuando está partida: 1 es el derecho. */
  pane?: 0 | 1; pin?: boolean }

export const state = reactive({
  ready: false, user: null as null | { id: number; name: string }, games: [] as Game[], drafts: [] as Draft[],
  tabs: [] as Tab[], active: '', /** Pestaña que enseña cada lado. El derecho vacío es una ventana sin partir. */ panes: ['', ''] as [string, string], pane: 0 as 0 | 1, ratio: 0.5, sideWidth: 256, asideWidth: 340, game: 0, offline: '', synced: 0, pm: 0, /** Escenas que esperan una respuesta tuya. */ turns: 0, palette: false, side: true, panel: true,
  sceneForm: null as null | { game: number; id: number }, newGame: false, report: false, /** Apunte de enciclopedia que se está escribiendo. */ entry: null as null | { game: number; seed?: Entry; onSaved?: (saved: Entry) => void; id?: string; kind?: 'pj' | 'pnj'; char?: number; name?: string; quote?: string; from?: { scene: number; msg: number; who: string } }, image: '', update: null as null | { state: string; version?: string; percent?: number; message?: string; at?: number; current: string; manualInstall?: boolean }, media: { images: true, embeds: true }, alerts: { ...ALERTS } as Alerts, toasts: [] as { id: number; text: string; bad: boolean }[],
})
const closed: { tab: Tab; index: number; left?: string; right?: string; collapsed: boolean }[] = []
export const tab = computed(() => state.tabs.find((t) => t.id === state.active))
export const split = computed(() => !!state.panes[1])
/** Está a la vista en alguno de los dos lados. */
export const front = (id: string) => state.panes[0] === id || state.panes[1] === id
export const paneTabs = (n: number) => state.tabs.filter((t) => (t.pane ?? 0) === n)
export const game = computed(() => state.games.find((g) => g.id === state.game))
export const unread = (scene: number) => { for (const g of state.games) for (const n of g.news) if (n.id === scene) return n.cantidad; return 0 }

let n = 0
export function toast(text: string, bad = false) {
  const id = ++n
  state.toasts.push({ id, text, bad })
  setTimeout(() => { state.toasts = state.toasts.filter((t) => t.id !== id) }, bad ? 7000 : 3500)
}
export const attempt = async <T>(p: Promise<T>): Promise<T | undefined> => { try { return await p } catch (e: any) { toast(e.message, true) } }

const keyOf = (t: Partial<Tab>) => ({
  scene: `scene:${t.scene}`, game: `game:${t.game}`, topic: `topic:${t.topic}`, chat: `chat:${t.game ?? 0}`, web: `web:${t.url}`, search: `search:${t.game ?? 0}${t.scene ? `:${t.scene}` : ''}${t.ref ? `:${t.ref}` : ''}`,
} as Record<string, string>)[t.kind!] ?? [t.kind, t.game, t.ref].filter((x) => x !== undefined).join(':')

/** Abre en pestaña, o salta a ella si ya existe. Nunca sustituye lo que se está leyendo. `side` la lleva a un lado concreto. */
export function open(t: Omit<Tab, 'id'>, background = false, side?: 0 | 1) {
  const id = keyOf(t), old = state.tabs.find((x) => x.id === id), pane = side ?? state.pane
  if (old) { Object.assign(old, t, { at: Date.now() }); if (side !== undefined && (old.pane ?? 0) !== side) moveTab(id, side) }
  else {
    const i = state.tabs.findIndex((x) => x.id === state.panes[pane])
    state.tabs.splice(i < 0 ? state.tabs.length : i + 1, 0, { ...t, id, pane, at: Date.now() })
    if (!state.panes[pane]) state.panes[pane] = id
  }
  if (!background) activate(id)
  save()
}
/** Abre al otro lado, partiendo la ventana si hace falta. */
export const openAside = (t: Omit<Tab, 'id'>) => open(t, false, split.value && state.pane === 1 ? 0 : 1)
export function close(id = state.active) {
  const t = state.tabs.find((x) => x.id === id)
  if (!t) return
  const n = (t.pane ?? 0) as 0 | 1, mates = paneTabs(n), i = mates.indexOf(t), next = mates[i + 1] ?? mates[i - 1]
  closed.push({ tab: { ...t }, index: i, left: mates[i - 1]?.id, right: mates[i + 1]?.id, collapsed: split.value && mates.length === 1 })
  if (closed.length > 50) closed.shift()
  state.tabs = state.tabs.filter((x) => x !== t)
  if (state.panes[n] === id) { state.panes[n] = next?.id ?? ''; if (!next) emptied(n) }
  if (state.active === id) activate(state.panes[state.pane] || state.panes[0])
  save()
}
/** Un lado se ha quedado sin pestañas: el otro ocupa toda la ventana. */
function emptied(n: 0 | 1) {
  if (n === 0) { for (const t of state.tabs) t.pane = 0; state.panes = [state.panes[1], ''] }
  state.pane = 0
  if (!state.tabs.length) open({ kind: 'home', title: 'Inicio' })
}
export function closeMany(l: Tab[]) { for (const t of l) if (!t.pin) close(t.id) }
export function moveTab(id: string, to: 0 | 1, before?: string) {
  const t = state.tabs.find((x) => x.id === id)
  if (!t) return
  const from = (t.pane ?? 0) as 0 | 1
  if (from !== to) {
    const mates = paneTabs(from), i = mates.indexOf(t), next = mates[i + 1] ?? mates[i - 1]
    t.pane = to
    if (state.panes[from] === id) state.panes[from] = next?.id ?? ''
    state.panes[to] = id; state.pane = to; state.active = id
    if (!next) { if (from === 0 && to === 1) { state.pane = 0; open({ kind: 'home', title: 'Inicio' }) } else emptied(from) }
  }
  if (before && before !== id) {
    state.tabs = state.tabs.filter((x) => x !== t)
    state.tabs.splice(state.tabs.findIndex((x) => x.id === before), 0, t)
  }
  activate(id)
}
export function unsplit() { for (const t of state.tabs) t.pane = 0; state.panes = [state.active, '']; state.pane = 0; save() }
/** Fijada: solo el icono, siempre delante y a salvo de «cerrar las demás». */
export function pin(id: string) {
  const t = state.tabs.find((x) => x.id === id)
  if (!t) return
  t.pin = !t.pin
  state.tabs = [...state.tabs.filter((x) => x.pin), ...state.tabs.filter((x) => !x.pin)]
  save()
}
export function reopen() {
  const item = closed.pop()
  if (!item) return
  const t = item.tab
  if (state.tabs.some(x => x.id === t.id)) return activate(t.id)
  // Si el cierre eliminó una columna, se recupera también su lado.
  if (!split.value && item.collapsed && !t.pane) {
    for (const x of state.tabs) x.pane = 1
    state.panes = ['', state.panes[0]]
  }
  const pane = t.pane === 1 && (split.value || item.collapsed) ? 1 : 0
  const mates = paneTabs(pane)
  const left = mates.findIndex(x => x.id === item.left), right = mates.findIndex(x => x.id === item.right)
  const pos = right >= 0 ? right : left >= 0 ? left + 1 : Math.min(item.index, mates.length)
  const pins = mates.filter(x => x.pin).length
  const i = t.pin ? Math.min(pos, pins) : Math.max(pos, pins)
  const at = mates[i] ? state.tabs.indexOf(mates[i]) : mates.length ? state.tabs.indexOf(mates.at(-1)!) + 1 : state.tabs.length
  state.tabs.splice(at, 0, { ...t, pane })
  activate(t.id)
}
export const canReopen = () => closed.length > 0
export function activate(id: string) {
  const t = state.tabs.find((x) => x.id === id)
  if (!t) return
  state.pane = (t.pane ?? 0) as 0 | 1
  state.panes[state.pane] = id
  state.active = id
  t.at = Date.now()
  if (t.game) state.game = t.game
  save()
}
export function step(d: number) {
  const l = paneTabs(state.pane), i = l.findIndex((t) => t.id === state.active)
  if (l.length) activate(l[(i + d + l.length) % l.length].id)
}
/** Silencia o reactiva una partida o una escena. */
export function mute(kind: 'games' | 'scenes', id: number) {
  const l = state.alerts[kind]
  state.alerts[kind] = l.includes(id) ? l.filter((x) => x !== id) : [...l, id]
  api.setPref('alerts', state.alerts)
  toast(l.includes(id) ? 'Volverás a recibir avisos.' : 'No recibirás avisos de aquí.')
}
let timer: any
function save() {
  clearTimeout(timer)
  timer = setTimeout(() => writeTabs().catch(() => {}), 400)
}
function writeTabs() {
  clearTimeout(timer)
  return api.setPref('tabs', { tabs: state.tabs.map(({ message, fraction, ...t }) => t), active: state.active, panes: state.panes, pane: state.pane, ratio: state.ratio, sideWidth: state.sideWidth, asideWidth: state.asideWidth, side: state.side, panel: state.panel })
}
export { save as saveLayout }

const pendingSaves = new Set<() => Promise<void> | void>()
export function beforeRefresh(save: () => Promise<void> | void) {
  pendingSaves.add(save)
  onScopeDispose(() => { pendingSaves.delete(save) })
}
let refreshing = false
export async function refreshApp() {
  if (refreshing) return
  refreshing = true
  try {
    if (state.ready && state.user) {
      await Promise.all([...pendingSaves].map(save => save()))
      await writeTabs()
      // El proceso principal mantiene las solicitudes aunque se recargue la interfaz.
      api.refreshNews().catch(() => {})
      if (tab.value?.game) api.scenes(tab.value.game, true).catch(() => {})
    }
    location.reload()
  } catch (e: any) {
    refreshing = false
    toast(e.message || 'No se pudo guardar antes de recargar.', true)
  }
}

/** Abre dentro de la aplicación cualquier dirección de la web: en su vista propia o, si no la tiene, incrustada. */
export async function openUrl(href: string, title = '', how: 'here' | 'back' | 'aside' = 'here') {
  let t = route(href, title)
  if (t.kind === 'message') {
    // El enlace permanente solo lleva el número: hay que averiguar en qué escena está.
    const at = await attempt(api.locate(t.message!))
    if (!at) return
    t = { kind: 'scene', scene: at.scene, game: at.game, title: at.title || 'Escena', message: t.message }
  }
  const place = t as Omit<Tab, 'id'>
  if (place.kind === 'home') place.title = 'Inicio'
  if (how === 'aside') openAside(place); else open(place, how === 'back')
}
/** Cualquier enlace que se pulse: lo de Umbría se queda dentro y lo demás va al navegador. */
export function follow(href: string, title = '', how: 'here' | 'back' | 'aside' = 'here') {
  if (/^(https?|mailto):/.test(href) && !isSite(href)) return void shell('external', href)
  openUrl(href, title, how)
}

/** La página original, aunque exista una vista propia. */
export const openWeb = (href: string, title = '') => { const u = new URL(href, SITE); u.searchParams.set('_web', '1'); openUrl(u.href, title) }

/** Lectura con caché que se refresca sola cuando el servidor trae cambios. */
export function useCached<T = any>(path: () => string | null, maxAge?: number) {
  const data = shallowRef<T | null>(null) as Ref<T | null>, error = ref(''), loading = ref(false)
  let off = () => {}, now = ''
  async function load() {
    off()
    const p = path()
    now = p ?? ''
    if (!p) { data.value = null; return }
    error.value = ''; loading.value = true
    off = on(`kv:${p}`, (v) => { data.value = v })
    try { const r = await api.cached(p, maxAge); if (now === p) data.value = r.data } catch (e: any) { if (now === p) error.value = e.message } finally { if (now === p) loading.value = false }
  }
  onScopeDispose(() => off())
  return { data, error, loading, load }
}

export async function boot() {
  on('games', (g) => { state.games = g })
  // Al salir, caducar la sesión o cambiar de cuenta se empieza de cero: nada de una cuenta puede quedar a la vista en otra.
  on('session', (u) => { if (u ? state.ready && state.user?.id !== u.id : state.user) location.reload(); else state.user = u })
  on('synced', (t) => { state.synced = t; state.offline = '' })
  on('offline', (m) => { state.offline = m })
  on('turns', (t) => { state.turns = t.turns.length })
  on('drafts', async () => { state.drafts = await api.drafts() })
  on('pm', (p) => { state.pm = p.contadores?.sin_leer?.entrada ?? 0 })
  on('open', (t) => open(t))
  on('link', (l) => (typeof l === 'string' ? openUrl(l) : openUrl(l.url, '', l.how)))
  // Con sesión conocida se pinta lo guardado al momento y se comprueba después.
  const offline = (e: any) => { state.offline = e.message; return state.user }
  state.user = await api.me()
  if (!state.user) state.user = await api.whoami().catch(offline)
  on('update', (u) => { state.update = u })
  state.update = await shell('update')
  await Promise.all([loadLook(), state.user && loadShelf(), state.user && followClosed()])
  Object.assign(state.media, await api.pref('media'))
  Object.assign(state.alerts, await api.pref('alerts'))
  const [games, pm, drafts, layout] = await Promise.all([api.games(), api.pmCount().catch(() => state.pm), api.drafts(), api.pref('tabs')])
  state.turns = state.user ? (await api.turns().catch(() => [])).length : 0
  state.games = games; state.pm = pm; state.drafts = drafts
  if (layout?.tabs?.length) {
    Object.assign(state, layout)
    // Lo guardado puede venir de una versión sin lados, o apuntar a una pestaña que ya no está.
    const has = (n: 0 | 1, id?: string) => paneTabs(n).some((t) => t.id === id)
    const pick = (n: 0 | 1) => (has(n, layout.panes?.[n]) ? layout.panes[n] : has(n, layout.active) ? layout.active : paneTabs(n)[0]?.id ?? '')
    state.panes = [pick(0), pick(1)]
    if (!state.panes[0]) unsplit()
    activate(state.panes[state.pane] || state.panes[0])
  } else open({ kind: 'home', title: 'Inicio' })
  const t = tab.value
  if (t?.game) state.game = t.game
  state.ready = true
}
