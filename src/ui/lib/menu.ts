import { reactive, type Directive } from 'vue'

export interface Item { t: string; i?: string; k?: string; run: () => void; danger?: boolean; off?: boolean; on?: boolean }
export type Items = (Item | '-' | false | null | undefined | 0 | '')[]
export const menu = reactive({ open: false, x: 0, y: 0, items: [] as (Item | '-')[], back: null as HTMLElement | null })

/** Sobre un enlace, una imagen, un campo o texto seleccionado manda el menú del sistema, que sabe copiar, corregir y guardar. */
const native = (e: Event) => {
  const t = e.target as HTMLElement
  return !!t.closest?.('a[href]:not([href="#"]), .prose img, input, textarea, select, [contenteditable]') || (!t.closest?.('.msg') && !!getSelection()?.toString().trim())
}
export function popup(e: MouseEvent, items: Items, force = false) {
  if (!force && native(e)) return
  e.preventDefault(); e.stopPropagation()
  const l = items.filter(Boolean) as (Item | '-')[]
  // Sin separadores sueltos cuando faltan opciones alrededor.
  const list = l.filter((x, i) => x !== '-' || (i > 0 && i < l.length - 1 && l[i - 1] !== '-'))
  if (!list.length) return
  const el = e.currentTarget as HTMLElement | null, r = el?.getBoundingClientRect?.()
  // Abierto con el teclado o con un botón no hay puntero: sale junto al elemento.
  const at = e.clientX || e.clientY ? [e.clientX, e.clientY] : r ? [r.left + 8, r.bottom] : [40, 40]
  Object.assign(menu, { open: true, x: at[0], y: at[1], items: list, back: document.activeElement as HTMLElement })
}
/** Menú que cuelga de un botón. */
export function drop(e: MouseEvent, items: Items) {
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
  popup(e, items, true)
  menu.x = r.left; menu.y = r.bottom + 4
}
/** `v-menu="() => [...]"`: las opciones se calculan al abrirlo. */
export const vMenu: Directive<HTMLElement & { _m?: () => Items }, () => Items> = {
  mounted(el, b) { el._m = b.value; el.addEventListener('contextmenu', (e) => popup(e, el._m!())) },
  updated(el, b) { el._m = b.value },
}
