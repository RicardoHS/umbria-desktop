import { onScopeDispose, ref, shallowRef, type Ref } from 'vue'
import { act, api } from './api'
import { attempt } from './store'
import { debounce } from './util'

/** Una página de la web convertida en datos. Mientras llega la siguiente se sigue viendo la anterior. */
export function usePage<T>(path: () => string, age: (p: string) => number, read: (html: string, path: string) => T) {
  const data = shallowRef<T | null>(null) as Ref<T | null>, error = ref(''), loading = ref(false)
  let now = ''
  async function load(force = false) {
    const p = (now = path())
    error.value = ''; loading.value = true
    try { const h = await api.html(p, force ? 0 : age(p)); if (now === p) data.value = read(h, p) } catch (e: any) { if (now === p) { error.value = e.message; data.value = null } } finally { if (now === p) loading.value = false }
  }
  return { data, error, loading, load }
}

/** Lo escrito sin enviar, guardado en el equipo hasta que la web confirma que lo tiene. */
export function useDraft<T extends object>(key: () => string, blank: () => T) {
  const value = ref(blank()) as Ref<T>
  let dirty = false
  const write = () => { dirty = false; return api.setPref(key(), value.value).catch(() => {}) }, later = debounce(write, 400)
  onScopeDispose(() => { later.cancel(); if (dirty) write() })
  return {
    value,
    load: async () => { value.value = { ...blank(), ...((await api.pref(key())) ?? {}) } },
    touch: () => { dirty = true; later() },
    clear: () => { later.cancel(); dirty = false; value.value = blank(); return api.setPref(key(), null).catch(() => {}) },
  }
}

/** Escritura que solo se da por hecha con una respuesta en datos: con la sesión caducada la web contesta con una página. */
export const send = (name: string, ...a: unknown[]): Promise<any> => attempt((async () => {
  const r = await act(`read.${name}`, ...a)
  if (!r || typeof r !== 'object') throw new Error('La web no ha confirmado el cambio. Lo que has escrito se conserva.')
  return r
})())
