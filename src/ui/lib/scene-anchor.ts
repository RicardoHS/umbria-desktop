import { watch, type Ref } from 'vue'

/** Última posición puesta por la aplicación y no por quien lee. */
const placed = new WeakMap<HTMLElement, number>()
export const byApp = (b: HTMLElement) => Math.abs((placed.get(b) ?? -9) - b.scrollTop) < 1.5

/**
 * Sujeta lo que se está leyendo. Los mensajes que no se ven tienen una altura estimada, y al cargarse otros por encima,
 * al medirse o al llegar una imagen, todo lo de debajo se movía. Aquí se recoloca antes de que se pinte.
 */
export function useSceneAnchor(box: Ref<HTMLElement | undefined>, paused: () => boolean) {
  let el: HTMLElement | undefined, id = '', edge: 'top' | 'bottom' = 'top', y = 0, height = 0, top = 0
  const offset = (e: HTMLElement, b: HTMLElement) => e.getBoundingClientRect()[edge] - b.getBoundingClientRect()[edge]
  const find = (b: HTMLElement) => (el?.isConnected ? el : (id && b.querySelector<HTMLElement>(`#${id}`)) || undefined)
  const seen = (b: HTMLElement) => { height = b.scrollHeight; top = b.scrollTop }
  const move = (b: HTMLElement, to: number) => { b.scrollTop = to; placed.set(b, b.scrollTop); seen(b) }

  function align() {
    const b = box.value
    if (!b?.clientHeight || paused()) return
    const e = find(b)
    if (!e) return seen(b)
    const d = offset(e, b) - y
    if (Math.abs(d) >= 1) move(b, b.scrollTop + d)
    else seen(b)
  }
  /** Se queda con lo primero que se ve: el párrafo, y no solo el mensaje, porque dentro también pueden cargarse imágenes. */
  function record() {
    const b = box.value
    if (!b?.clientHeight) return
    seen(b)
    const all = b.querySelectorAll<HTMLElement>('.msg'), from = b.getBoundingClientRect().top
    if (!all.length) { el = undefined; id = ''; return }
    if (b.scrollHeight - b.scrollTop - b.clientHeight < 2) { edge = 'bottom'; el = all[all.length - 1] }
    else {
      edge = 'top'
      let lo = 0, hi = all.length - 1
      while (lo < hi) { const m = (lo + hi) >> 1; if (all[m].getBoundingClientRect().bottom > from) hi = m; else lo = m + 1 }
      el = all[lo]
    }
    id = el.id
    y = offset(el, b)
    if (edge === 'top' && y < 0) for (const x of el.querySelectorAll<HTMLElement>('.prose > *')) {
      const at = offset(x, b)
      if (at >= 0 && at < b.clientHeight) { el = x; y = at; break }
    }
  }
  function scrolled() {
    const b = box.value
    if (!b || paused() || byApp(b)) return
    // Si a la vez ha cambiado el contenido, se respeta lo que se ha desplazado y se corrige el resto.
    if (b.scrollHeight !== height && find(b)) { y -= b.scrollTop - top; align() }
    placed.delete(b)
    record()
  }
  watch(box, (b, _, cleanup) => {
    if (!b) return
    b.style.overflowAnchor = 'none'
    const size = new ResizeObserver(align)
    size.observe(b)
    const inner = new MutationObserver(() => { for (const x of b.children) size.observe(x) })
    inner.observe(b, { childList: true })
    for (const x of b.children) size.observe(x)
    b.addEventListener('scroll', scrolled, { passive: true })
    cleanup(() => { size.disconnect(); inner.disconnect(); b.removeEventListener('scroll', scrolled) })
  }, { flush: 'post', immediate: true })
  /** Lleva un mensaje al principio de la vista y lo deja ahí hasta que se desplace quien lee. */
  function pin(e: HTMLElement) { el = e; id = e.id; edge = 'top'; y = 0; align() }
  function end() { const b = box.value; if (b?.clientHeight) { move(b, b.scrollHeight); record(); placed.set(b, b.scrollTop) } }
  return { pin, end, record }
}
