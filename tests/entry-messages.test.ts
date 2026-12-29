import { beforeEach, expect, it } from 'vitest'
import { Db } from '../src/core/db'
import { flatten, spots } from '../src/core/find'
import { action, webShortcut } from '../src/core/shortcuts'
import { memorySql } from './helpers'

let db: Db
const msg = (id: number, nombre: string, texto: string, id_personaje?: number) => ({ id, fecha: id, texto, emisor: { nombre, url: '/f.png', id_personaje } }) as any
beforeEach(() => {
  db = new Db(memorySql())
  db.putPage(1, 9, 1, { escena: { title: 'Taberna' }, partida: { id: 9 }, pages: 1, messages: 5 } as any, [
    msg(1, 'Aldara', 'Buenas noches a todos', 6), msg(2, 'El Capitán', 'Soy el capitán y no me fío de Aldara'), msg(3, 'Tabernero', 'Aldara, tu cerveza', 7),
    msg(4, 'EL CAPITAN', 'Bebamos cerveza'), msg(5, 'Aldara', 'Me llamo Aldara', 6)])
  db.putPage(2, 9, 1, { escena: { title: 'Puerto' }, partida: { id: 9 }, pages: 1, messages: 2 } as any, [msg(6, 'Aldara', 'Otra Aldara distinta', 8), msg(7, 'Aldara', 'El barco zarpa', 6)])
  db.putPage(3, 10, 1, { escena: { title: 'Otra' }, partida: { id: 10 }, pages: 1, messages: 1 } as any, [msg(8, 'Aldara', 'Aldara de otra partida', 6)])
})
const ids = (r: any) => r.hits.map((h: any) => h.id)
const aldara = { game: 9, names: ['Aldara'], char: 6, person: true }

it('reúne lo que ha escrito un personaje, de lo más reciente a lo más antiguo y sin confundirlo con su homónimo', () => {
  const r = db.entryMessages({ ...aldara, mode: 'by' })
  expect(ids(r)).toEqual([7, 5, 1])
  expect(r).toMatchObject({ total: 3, authors: [], scenes: [{ id: 1, title: 'Taberna', n: 2 }, { id: 2, title: 'Puerto', n: 1 }] })
  expect(ids(db.entryMessages({ ...aldara, mode: 'by', order: 'old', limit: 2 }))).toEqual([1, 5])
})
it('reconoce al PNJ de la dirección por el nombre con el que firma y por sus otros nombres', () => {
  expect(ids(db.entryMessages({ game: 9, mode: 'by', person: true, names: ['El capitán'] }))).toEqual([4, 2])
  expect(ids(db.entryMessages({ game: 9, mode: 'by', person: true, names: ['Mesonero', 'Tabernero'] }))).toEqual([3])
  expect(ids(db.entryMessages({ game: 9, mode: 'by', person: true, names: ['Nadie'] }))).toEqual([])
  expect(ids(db.entryMessages({ game: 9, mode: 'by', person: true, names: ['  '] }))).toEqual([])
})
it('las menciones no repiten sus propios mensajes ni cuentan la firma', () => {
  const r = db.entryMessages({ ...aldara, mode: 'about' })
  expect(ids(r)).toEqual([6, 3, 2])
  expect(r.authors).toEqual(['Aldara', 'El Capitán', 'Tabernero'])
  expect(r.hits[1].snippet).toContain('\x01Aldara\x02')
  expect(ids(db.entryMessages({ game: 9, mode: 'about', names: ['cerveza', 'barco'] }))).toEqual([7, 4, 3])
})
it('filtra por texto, escena, autor y estrellas, y las listas de los filtros no se encogen', () => {
  const about = { ...aldara, mode: 'about' as const }
  expect(ids(db.entryMessages({ ...about, q: 'cerv' }))).toEqual([3])
  expect(ids(db.entryMessages({ ...about, q: '"' }))).toEqual([6, 3, 2])
  const one = db.entryMessages({ ...about, scene: 1, author: 'Tabernero' })
  expect(ids(one)).toEqual([3]); expect(one.scenes).toHaveLength(2); expect(one.authors).toHaveLength(3)
  expect(ids(db.entryMessages({ ...aldara, mode: 'by', ids: [1, 2] }))).toEqual([1])
  expect(ids(db.entryMessages({ ...aldara, mode: 'by', ids: [] }))).toEqual([])
  expect(ids(db.entryMessages({ ...aldara, mode: 'by', q: 'noches' }))).toEqual([1])
})
it('busca en la escena el texto tal cual, sin tildes ni mayúsculas y en orden de lectura', () => {
  expect(db.findInScene(1, ' CAPITAN ')).toEqual({ stored: 5, hits: [{ id: 2, page: 1, idx: 1 }] })
  expect(db.findInScene(1, 'erv').hits.map((h) => h.id)).toEqual([3, 4])
  expect(db.findInScene(1, '  ')).toEqual({ stored: 5, hits: [] })
})
it('sitúa cada coincidencia en el texto original', () => {
  const t = 'Él dijo:\n  «él, ÉL»', at = (q: string) => spots(t, q).map(([a, b]) => t.slice(a, b))
  expect(at('el')).toEqual(['Él', 'él', 'ÉL'])
  expect(at('dijo: «el')).toEqual(['dijo:\n  «él'])
  expect(spots('e\u0301l', 'el')).toEqual([[0, 3]])
  expect(spots('algo', ' ')).toEqual([])
  expect(flatten('A  b\nC')).toBe('a b c')
})
it('Ctrl+F busca en la escena, pero respeta a quien ya usaba ese atajo', () => {
  const press = { key: 'f', ctrlKey: true }
  expect(action(press)).toBe('find')
  expect(action(press, { side: 'Mod+F' })).toBe('side')
  expect(webShortcut(press)).toBe(false)
})
