import { shallowRef } from 'vue'
import { api, on } from './api'
import { debounce } from './util'

/** Escenas que se saben cerradas, de cualquier partida: las pestañas y las listas solo conocen el número de la escena. */
export const closedScenes = shallowRef<ReadonlySet<number>>(new Set())
const load = async () => { closedScenes.value = new Set(await api.closedScenes()) }
export function followClosed() {
  const later = debounce(() => { load().catch(() => {}) }, 60)
  on('scenes', later); on('indexReset', later)
  return load().catch(() => {})
}
/** Candado para los sitios que solo admiten texto, como las opciones de un desplegable. */
export const lockText = (id: number) => (closedScenes.value.has(id) ? '🔒 ' : '')
