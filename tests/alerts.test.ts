import { expect, it } from 'vitest'
import { ALERTS, isQuiet, notices } from '../src/core/alerts'
const x = (scene: number, game = 1) => ({ game, gameTitle: `P${game}`, scene, title: `E${scene}`, n: 1 })
const at = (h: number, m = 0) => new Date(2026, 0, 1, h, m)
it('no molestar funciona cruzando la medianoche', () => {
  const q = { on: true, from: '23:00', to: '08:00' }
  expect([isQuiet(q, at(23)), isQuiet(q, at(3)), isQuiet(q, at(8)), isQuiet(q, at(12))]).toEqual([true, true, false, false])
})
it('lo silenciado no avisa', () => { expect(notices([x(1), x(2), x(3, 2)], { ...ALERTS, games: [2], scenes: [1] }).map((n) => n.open.scene)).toEqual([2]) })
it('muchos avisos se resumen en uno', () => { const r = notices([x(1), x(2), x(3), x(4, 2)], ALERTS); expect(r).toHaveLength(1); expect(r[0]).toMatchObject({ title: '4 mensajes nuevos', body: 'P1, P2' }) })
it('sin vista previa no se filtra ningún nombre', () => { expect(JSON.stringify(notices([x(1)], { ...ALERTS, preview: false }))).not.toMatch(/P1|E1/) })
