import type { Backend, Exposed } from '../../core/backend'

declare global {
  interface Window {
    desktop: {
      platform: string
      call(m: string, args: unknown[]): Promise<{ ok?: any; error?: string; status?: number }>
      shell(a: string, arg?: unknown): Promise<{ ok?: any; error?: string }>
      chat(a: string, arg?: unknown): Promise<{ ok?: any; error?: string }>
      on(fn: (e: string, p: any) => void): () => void
    }
  }
}
const open = (r: { ok?: any; error?: string; status?: number }) => {
  if (r.error !== undefined) throw Object.assign(new Error(r.error), { status: r.status })
  return r.ok
}
// Vue envuelve los objetos en proxies y el puente no puede clonarlos.
const raw = (v: any): any => (v === null || typeof v !== 'object' || v instanceof Uint8Array ? v : Array.isArray(v) ? v.map(raw) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, raw(x)])))

type Api = { [K in Exposed]: Backend[K] extends (...a: infer A) => infer R ? (...a: A) => Promise<Awaited<R>> : never }
export const api = new Proxy({} as Api, { get: (_, m: string) => (...a: unknown[]) => window.desktop.call(m, a.map(raw)).then(open) })
/** Acción de escritura de `src/core/actions`: act('play.setLife', id, 12) */
export const act = (name: string, ...a: unknown[]): Promise<any> => api.act(name, ...a)
export const shell = (a: string, arg?: unknown) => window.desktop.shell(a, raw(arg)).then(open)
export const chat = (a: string, arg?: unknown) => window.desktop.chat(a, raw(arg)).then(open)

const subs = new Map<string, Set<(p: any) => void>>()
window.desktop?.on((e, p) => { subs.get(e)?.forEach((f) => f(p)) })
export function on(e: string, f: (p: any) => void) {
  if (!subs.has(e)) subs.set(e, new Set())
  subs.get(e)!.add(f)
  return () => { subs.get(e)!.delete(f); if (!subs.get(e)!.size) subs.delete(e) }
}
