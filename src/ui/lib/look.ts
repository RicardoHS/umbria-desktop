import { binding, type Bindings, type Command } from '../../core/shortcuts'
import { mod } from './util'
import { reactive } from 'vue'
import { api, on, shell } from './api'

/** Opciones propias de la lectura de escenas (minimapa, saltos…). Se añaden aquí con su valor inicial. */
export const SCENE_LOOK = {
  minimap: 'detail' as 'detail' | 'compact' | 'off',
  mapColors: true,
  mapPreview: true,
  navigation: true,
  shortcuts: true,
  autoLoad: true,
  dates: true,
  approximate: true,
  groupScenes: true,
  autoIndex: true,
  indexProgress: true,
  history: true,
  bookmarks: true,
  favorites: true,
  savedSearches: true,
  autoWiki: true,
  portraits: true,
  postNumber: true,
  gameNumber: true,
  lineHeight: 1.65,
  readers: true,
  bigFace: true,
  widthGrip: true,
  hold: true,
}
/** Todo lo que cambia cómo se ve la aplicación, en un solo sitio. Es del equipo, no de la cuenta: cada pantalla pide lo suyo. */
export const LOOK = {
  bindings: {} as Bindings,
  /** Tamaño de toda la interfaz. 0 = según la pantalla. */
  zoom: 0,
  /** Texto de lectura, en píxeles. */
  size: 17,
  /** Ancho de la columna de lectura, en píxeles. 0 = todo el hueco. */
  width: 860,
  /** Retrato de quien habla: pequeño, mediano o grande. */
  face: 'l' as 's' | 'm' | 'l',
  /** Tipo de letra de los mensajes. */
  font: 'serif' as 'serif' | 'sans',
  scene: { ...SCENE_LOOK },
}
export type Look = typeof LOOK
export const look = reactive({ ...LOOK, scene: { ...SCENE_LOOK } }) as Look
/** Aumento que se está aplicando de verdad, también en automático. */
export const zoom = reactive({ now: 1 })

export const hint = (id: Command) => binding(id, look.bindings).replace('Mod+', mod + ' ').replace('Shift+', '⇧ ')
const FACE = { s: 44, m: 72, l: 104 }
function paint() {
  const s = document.documentElement.style
  s.setProperty('--size', `${look.size}px`)
  s.setProperty('--w', look.width ? `${look.width}px` : '100%')
  s.setProperty('--face', `${FACE[look.face]}px`)
  s.setProperty('--read', look.font === 'sans' ? 'var(--ui)' : "'Literata Variable', Georgia, serif")
}
let timer: any
/** Cambia, aplica y guarda. `scene` se mezcla, no se sustituye. */
export function setLook(p: Partial<Omit<Look, 'scene'>> & { scene?: Partial<Look['scene']> }) {
  const { scene, ...rest } = p
  Object.assign(look, rest)
  Object.assign(look.scene, scene)
  paint()
  if (p.zoom !== undefined) shell('zoom', p.zoom)
  clearTimeout(timer)
  const persist = () => api.setPref('look', look).catch(() => {})
  if (p.bindings) persist()
  else timer = setTimeout(persist, 250)
}
export async function loadLook() {
  const [saved, size] = await Promise.all([api.pref('look'), api.pref('size')])
  const { scene, ...rest } = saved ?? (size ? { size } : {}) as any
  Object.assign(look, rest)
  Object.assign(look.scene, scene)
  paint()
  zoom.now = (await shell('zoom'))?.now ?? 1
}
on('zoom', (z: { now: number; set: number }) => { zoom.now = z.now; look.zoom = z.set })
on('zoomStep', (d: number) => stepZoom(d))
const STEPS = [0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.35, 1.5, 1.75, 2]
export function stepZoom(d: number) {
  if (!d) return setLook({ zoom: 0 })
  const at = STEPS.reduce((a, x, i) => (Math.abs(x - zoom.now) < Math.abs(STEPS[a] - zoom.now) ? i : a), 0)
  setLook({ zoom: STEPS[Math.max(0, Math.min(STEPS.length - 1, at + d))] })
}
