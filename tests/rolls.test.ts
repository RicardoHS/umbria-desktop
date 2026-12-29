import { expect, it } from 'vitest'
import { Backend } from '../src/core/backend'
import { secretRoll, veil, veiled, veilMessage } from '../src/core/rolls'
import { FakeUmbria, memorySql } from './helpers'

const roll = (id: number, oculta: boolean, gm: boolean) => ({
  html: `<p>${oculta && !gm ? 'Tirada oculta' : 77}</p>`,
  fila: { id, nombre: 'Aldara', avatar: '/a.png', motivo: 'Sigilo', oculta: oculta && !gm, resumen: { total: 77, grupos: [{ dados: [{ valor: 77, caras: 100 }] }] } },
  detalle: { resultados: [{ oculta, es_director: gm, tiradas: [{ total: 77 }] }] },
})
const msg = (id: number, tiradas: any[]) => ({ id, texto: 'x', fecha: id, emisor: { nombre: 'Aldara', id_personaje: 7 }, tiradas }) as any
const meta = { escena: { title: 'R' }, partida: { id: 1 }, pages: 1, messages: 1 }

it('quien no dirige solo sabe que hubo una tirada oculta', () => {
  const t = veil(roll(4, true, false))
  expect(t).toEqual({ fila: { id: 4, nombre: 'Aldara', avatar: '/a.png', oculta: true } })
  expect(veil(t)).toEqual(t)
  // Sin la fila resumida manda el detalle.
  expect(JSON.stringify(veil({ ...roll(4, true, false), fila: undefined }))).not.toContain('77')
  expect(JSON.stringify(veil({ id: 1, grupo: 't1', oculta: true, resumen: { total: 77 }, motivo: 'Sigilo' }))).not.toMatch(/77|Sigilo/)
})
it('dirección ve el resultado y sabe que fue oculta; las demás no cambian', () => {
  const mine = roll(4, true, true), open = roll(5, false, false)
  expect([veiled(mine), secretRoll(mine)]).toEqual([false, true])
  expect(veil(mine)).toBe(mine)
  expect([veil(open), secretRoll(open)]).toEqual([open, false])
  expect(veilMessage(msg(1, [open]))).toEqual(msg(1, [open]))
})
it('el resultado no llega a la base, y se quita de lo que ya estaba guardado', () => {
  const sql = memorySql(), b = new Backend(sql, new FakeUmbria().transport, () => {})
  b.db.putPage(3, 1, 1, meta, [msg(9, [roll(4, true, false)])])
  const stored = () => sql.get('select json from messages where id=9')!.json as string
  expect(stored()).not.toMatch(/77|Sigilo/)
  expect(b.db.putPage(3, 1, 1, meta, [msg(9, [roll(4, true, false)])]).changed).toBe(false)
  // Mensaje guardado antes de este cambio.
  sql.run('update messages set json=? where id=9', JSON.stringify(msg(9, [roll(4, true, false), roll(5, false, false)])))
  sql.run("delete from kv where k='hiddenRollsV1'")
  const again = new Backend(sql, new FakeUmbria().transport, () => {})
  expect(again.db.pageMessages(3, 1)[0].tiradas.map((t: any) => t.fila.resumen?.total)).toEqual([undefined, 77])
  // Si la web deja de ocultarla, al volver a leerla aparece.
  again.db.putPage(3, 1, 1, meta, [msg(9, [roll(4, false, false)])])
  expect(stored()).toContain('77')
})
