import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Net } from '../src/core/net'
import type { Req, Res } from '../src/core/types'

let sent: string[], status: number, ms: number, busy: number, peak: number
beforeEach(() => { vi.useFakeTimers(); sent = []; status = 200; ms = 50; busy = peak = 0 })
afterEach(() => { vi.useRealTimers() })
const net = (l = {}) => new Net(async (r: Req): Promise<Res> => {
  sent.push(r.path); peak = Math.max(peak, ++busy)
  await new Promise((f) => setTimeout(f, ms)); busy--
  return { status, body: '', headers: {} }
}, { user: 4, background: 1, burst: 20, perMinute: 60, gap: 1000, ...l })
const run = (t: number) => vi.advanceTimersByTimeAsync(t)

it('las lecturas iguales a la vez son una sola petición', async () => {
  const x = net(); const all = [1, 2, 3].map(() => x.send({ path: '/a' })); await run(100); await Promise.all(all)
  expect(sent).toEqual(['/a'])
})
it('las escrituras iguales no se fusionan', async () => {
  const x = net(); x.send({ method: 'POST', path: '/a' }); x.send({ method: 'POST', path: '/a' }); await run(100); expect(sent.length).toBe(2)
})
it('nunca hay más de cuatro a la vez', async () => { const x = net(); for (let i = 0; i < 12; i++) x.send({ path: `/${i}` }); await run(1000); expect(sent.length).toBe(12); expect(peak).toBe(4) })
it('lo del usuario adelanta a lo automático, que va de una en una y espaciado', async () => {
  const x = net(); for (let i = 0; i < 5; i++) x.send({ path: `/bg${i}`, bg: true }); x.send({ path: '/user' }); await run(500)
  expect(sent).toEqual(['/bg0', '/user']); await run(3000); expect(sent.length).toBeLessThanOrEqual(5)
})
it('pasada la ráfaga se limita a una por segundo', async () => { const x = net(); for (let i = 0; i < 60; i++) x.send({ path: `/${i}` }); await run(10_000); expect(sent.length).toBeGreaterThan(20); expect(sent.length).toBeLessThan(34) })
it('si el servidor pide calma, lo automático se detiene y el usuario puede seguir', async () => {
  const x = net(); status = 429; x.send({ path: '/a' }); await run(100); expect(x.calm).toBe(false)
  status = 200; x.send({ path: '/bg', bg: true }); x.send({ path: '/user' }); await run(1000); expect(sent).toEqual(['/a', '/user'])
  await run(10_000); expect(sent).toContain('/bg')
})
