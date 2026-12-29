import { reactive } from 'vue'
import { plain } from '../../core/html'
import { api } from './api'
import type { Msg } from '../../core/types'
import type { SavedRoll } from './saved-dice'

export type Place = { scene: number; game: number; message: number; title: string; author: string; at: number; excerpt?: string; fraction?: number }
export type Filter = { name: string; q: string; game: number; scene: number; author: string; from: string; to: string; order: 'rank' | 'new' | 'old' }
type Shelf = { recent: Place[]; stars: Place[]; favorites: number[]; pinned: number[]; filters: Filter[]; dice: SavedRoll[] }
export const shelf = reactive<Shelf>({ recent: [], stars: [], favorites: [], pinned: [], filters: [], dice: [] })

export async function loadShelf() {
  await Promise.all((Object.keys(shelf) as (keyof Shelf)[]).map(async k => {
    const saved = await api.pref('reading.' + k)
    if (Array.isArray(saved)) Object.assign(shelf, { [k]: saved })
  }))
}
export function keep<K extends keyof Shelf>(k: K, value: Shelf[K]) {
  shelf[k] = value
  return api.setPref('reading.' + k, value)
}
export function place(scene: number, game: number, title: string, m: Msg, fraction = 0): Place {
  return { scene, game, title, message: m.id, author: m.emisor.nombre, at: Date.now(), excerpt: plain(m.texto ?? '').slice(0, 115), fraction }
}
export function record(row: Place) {
  return keep('recent', [row, ...shelf.recent.filter(x => x.scene !== row.scene)].slice(0, 200))
}
export function star(row: Place) {
  const rest = shelf.stars.filter(x => x.message !== row.message)
  return keep('stars', rest.length === shelf.stars.length ? [row, ...rest] : rest)
}
export function flagScene(k: 'favorites' | 'pinned', id: number) {
  return keep(k, shelf[k].includes(id) ? shelf[k].filter(n => n !== id) : [id, ...shelf[k]])
}
