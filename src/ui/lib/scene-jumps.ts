import { nextTick, onScopeDispose, ref, type Ref } from 'vue'
import type { PageData } from '../../core/types'
import { api } from './api'
import { type Position, clamp } from './scene-map'
import { toast } from './store'

/** Un salto mantiene una ventana contigua. Nunca mezcla dos grupos de páginas separadas. */
export function useSceneJumps(scene: number, pages: Ref<PageData[]>, box: Ref<HTMLElement | undefined>,
  loading: Ref<boolean>, reading: () => boolean, hit: Ref<number>) {
  const jumping = ref(false)
  const frame = () => new Promise<void>((done) => requestAnimationFrame(() => done()))
  let gone = false, timer: ReturnType<typeof setTimeout>
  onScopeDispose(() => { gone = true; clearTimeout(timer) })

  async function visit(point: Position): Promise<boolean> {
    if (!reading() || jumping.value || loading.value || !box.value) return false
    const before = pages.value, b = box.value, scroll = b.scrollTop
    const sizing: HTMLElement[] = []
    const anchor = b.style.overflowAnchor
    b.style.overflowAnchor = 'none'
    jumping.value = true
    try {
      let page = before.find((x) => x.page === point.page)
      // El identificador de un punto guardado sigue siendo válido si la paginación cambia.
      const id = point.id
      if (id) page = before.find((x) => x.messages.some((m) => m.id === id))
      if (!page) {
        const cache = await api.cachedPage(scene, point.page, id)
        if (gone || !reading()) return false
        const local = cache && (!id || cache.messages.some((m) => m.id === id)) ? cache : null
        const stable = local && local.page < local.pages && Date.now() - local.ts < 86_400_000 && local.messages.every((m) => m.leido)
        if (local && stable) page = local
        else {
          try { page = await api.openPage(scene, point.page, id) }
          catch (e: any) {
            if (!local || e.status === 401 || e.status === 403) throw e
            page = local
            toast('Se muestra la copia guardada en este equipo.')
          }
        }
        if (gone || !reading()) return false
        if (id && !page.messages.some((m) => m.id === id)) throw new Error('El mensaje guardado ya no está disponible.')
        if (!page.messages.length) throw new Error('La página ya no tiene mensajes.')
        pages.value = [page]
        await nextTick()
      }
      const m = id ? page.messages.find((x) => x.id === id) : page.messages[clamp(point.index, 0, page.messages.length - 1)]
      const node = m && b.querySelector<HTMLElement>(`#m${m.id}`)
      if (!node || !m) throw new Error('No se ha podido localizar el mensaje.')
      // Medimos solo la página de destino, nunca el historial completo.
      for (const msg of page.messages) {
        const row = b.querySelector<HTMLElement>(`#m${msg.id}`)
        if (row) { sizing.push(row); row.style.contentVisibility = 'visible' }
      }
      const align = () => {
        if (gone || !node.isConnected) return
        if (page.page === 1 && m === page.messages[0] && point.fraction === 0) { b.scrollTop = 0; return }
        const rect = node.getBoundingClientRect()
        b.scrollTop += rect.top - b.getBoundingClientRect().top + rect.height * point.fraction
      }
      // Al saltar, Chromium sustituye las alturas estimadas de content-visibility
      // en varias pasadas. Ajustamos el destino hasta que deje de moverse.
      for (let i = 0; i < 5; i++) {
        align()
        await frame()
        if (gone || !node.isConnected) break
        const rect = node.getBoundingClientRect()
        const delta = rect.top - b.getBoundingClientRect().top + rect.height * point.fraction
        if (i >= 2 && Math.abs(delta) < 1) break
      }
      clearTimeout(timer)
      hit.value = m.id
      timer = setTimeout(() => { if (hit.value === m.id) hit.value = 0 }, 1700)
      await frame()
      return true
    } catch (e: any) {
      if (!gone) {
        if (pages.value !== before) { pages.value = before; await nextTick(); b.scrollTop = scroll }
        toast(e.message, true)
      }
      return false
    } finally {
      for (const row of sizing) row.style.removeProperty('content-visibility')
      b.style.overflowAnchor = anchor
      jumping.value = false
    }
  }
  return { jumping, visit }
}
