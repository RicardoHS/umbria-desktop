import { shelf, flagScene, place, star } from './reading'
import { hint, look } from './look'
import type { Msg } from '../../core/types'
import { api, shell } from './api'
import type { Items } from './menu'
import { activate, attempt, canReopen, close, closeMany, game as current, moveTab, mute, open, openAside, paneTabs, pin, reopen, split, state, toast, unsplit, type Tab } from './store'
import { SITE } from './route'
import { mod } from './util'
import { webUrl } from './weburl'
import { canBeside, entryOf, showEntry } from './wiki'

export const copy = (text: string, said = 'Enlace copiado.') => navigator.clipboard.writeText(text).then(() => toast(said), () => toast('No se ha podido copiar.', true))
/** Lo que tienen en común todas las cosas que se abren en una pestaña. */
export const placeItems = (t: Omit<Tab, 'id'>): Items => [
  { t: 'Abrir', i: 'next', run: () => open(t) }, { t: 'Abrir en segundo plano', i: 'plus', k: `${mod} clic`, run: () => open(t, true) }, { t: 'Abrir al otro lado', i: 'split', run: () => openAside(t) },
]
const linkItems = (t: Partial<Tab>): Items => { const u = webUrl(t as Tab); return [{ t: 'Copiar enlace', i: 'link', run: () => copy(u) }, { t: 'Abrir en el navegador', i: 'out', run: () => shell('external', u) }] }
export const placeMenu = (t: Omit<Tab, 'id'>): Items => [...placeItems(t), '-', ...linkItems(t)]

const muted = (kind: 'games' | 'scenes', id: number) => state.alerts[kind].includes(id)
/** La enciclopedia: al lado de lo que se lee, si es una escena de esa partida, o en su pestaña. */
export const wikiItems = (game: number, t = 'Enciclopedia'): Items => canBeside(game)
  ? [{ t: `${t} al lado`, i: 'wiki', run: () => showEntry(game) }, { t: `${t} en una pestaña`, i: 'out', run: () => showEntry(game, undefined, 'tab') }]
  : [{ t, i: 'wiki', run: () => showEntry(game, undefined, 'tab') }]
export function gameMenu(g: { id: number; title: string }, here = false): Items {
  const mine = state.games.find((x) => x.id === g.id), gm = mine?.role === 'director', t = { kind: 'game' as const, game: g.id, title: g.title }
  const go = (kind: any, title: string, x = {}) => () => open({ kind, game: g.id, title, ...x })
  return [
    ...(here ? [] : [...placeItems(t), '-' as const]),
    { t: 'Chat de la partida', i: 'chat', run: go('chat', `Chat · ${g.title}`) }, { t: 'Tableros', i: 'map', run: go('game', g.title, { q: 'boards' }) }, ...wikiItems(g.id), { t: 'Anexos y música', i: 'image', run: go('annex', 'Anexos') }, { t: 'Barajas', i: 'cards', run: go('decks', 'Barajas') },
    '-',
    { t: 'Buscar en la partida', i: 'search', run: go('search', `Buscar · ${g.title}`) }, { t: 'Exportar a EPUB o PDF', i: 'down', run: go('export', `Exportar · ${g.title}`) },
    '-',
    gm && { t: 'Actualizar lista y estado de las escenas', i: 'clock', run: () => attempt(api.scenes(g.id, true).then(list => {
      const confirmed = list.filter(s => s.finished !== undefined)
      toast(confirmed.length + ' de ' + list.length + ' escenas con estado conocido. Cerradas · ' + confirmed.filter(s => s.finished).length)
    })) },
    gm && { t: 'Panel de dirección', i: 'chart', run: go('game', g.title, { q: 'lead' }) }, gm && { t: 'Nueva escena', i: 'plus', run: () => { state.sceneForm = { game: g.id, id: 0 } } }, gm && { t: 'Configurar la partida', i: 'gear', run: go('config', 'Configurar partida') },
    mine && { t: 'Silenciar los avisos', i: 'mute', on: muted('games', g.id), run: () => mute('games', g.id) },
    '-', ...linkItems(t),
  ]
}
export function sceneMenu(s: { id: number; game: number; title: string }, here = false): Items {
  const gm = state.games.find((g) => g.id === s.game)?.role === 'director', t = { kind: 'scene' as const, scene: s.id, game: s.game, title: s.title }
  return [
    ...(here ? [{ t: 'Buscar en esta escena', i: 'search', k: hint('find'), run: () => { dispatchEvent(new Event('find')) } }, { t: 'Buscar con filtros', i: 'search', run: () => open({ kind: 'search', game: s.game, scene: s.id, title: `Buscar · ${s.title}` }) }] : [...placeItems(t), '-' as const, { t: 'Escribir en ella', i: 'edit', run: () => open({ ...t, q: 'write' }) }]),
    look.scene.favorites && { t: 'Escena favorita', i: 'star', on: shelf.favorites.includes(s.id), run: () => attempt(flagScene('favorites', s.id)) },
    look.scene.favorites && { t: 'Fijar arriba en mi lista', i: 'pin', on: shelf.pinned.includes(s.id), run: () => attempt(flagScene('pinned', s.id)) },
    { t: 'Silenciar los avisos', i: 'mute', on: muted('scenes', s.id), run: () => mute('scenes', s.id) },
    gm && '-', gm && { t: 'Editar la escena', i: 'edit', run: () => { state.sceneForm = { game: s.game, id: s.id } } }, gm && { t: 'Nueva escena', i: 'plus', run: () => { state.sceneForm = { game: s.game, id: 0 } } },
    '-', ...linkItems(t),
  ]
}
export function tabMenu(t: Tab): Items {
  const n = (t.pane ?? 0) as 0 | 1, mates = paneTabs(n), i = mates.indexOf(t), others = mates.filter((x) => x !== t && !x.pin), right = mates.slice(i + 1).filter((x) => !x.pin)
  const g = t.game ? state.games.find((x) => x.id === t.game) : undefined
  return [
    { t: 'Cerrar', i: 'x', k: hint('close'), run: () => close(t.id) }, { t: 'Cerrar las demás', off: !others.length, run: () => { closeMany(others); activate(t.id) } }, { t: 'Cerrar las de la derecha', off: !right.length, run: () => closeMany(right) },
    t.game && { t: 'Cerrar las de esta partida', run: () => closeMany(state.tabs.filter((x) => x.game === t.game)) },
    { t: 'Reabrir la última cerrada', i: 'back', k: hint('reopen'), off: !canReopen(), run: reopen },
    '-',
    { t: 'Fijar', i: 'pin', on: t.pin, run: () => pin(t.id) }, { t: n ? 'Mover al lado izquierdo' : 'Mover al lado derecho', i: 'split', run: () => moveTab(t.id, n ? 0 : 1) }, split.value && { t: 'Juntar los dos lados', run: unsplit },
    '-',
    t.scene && { t: 'Silenciar la escena', i: 'mute', on: muted('scenes', t.scene), run: () => mute('scenes', t.scene!) },
    g && t.kind !== 'game' && { t: 'Ir a la partida', i: 'book', run: () => open({ kind: 'game', game: g.id, title: g.title }) },
    ...(t.kind === 'settings' ? [] : ['-' as const, ...linkItems(t)]),
  ]
}
export function messageMenu(m: Msg, x: { tab: Tab; game: number; manage: boolean; write: boolean; quote: () => void; edit: () => void; remove: () => void; select: () => void; sheet: (id: number) => void }): Items {
  const scene = x.tab.scene!, who = m.emisor.nombre, said = getSelection()?.toString().trim() ?? ''
  const from = { scene, msg: m.id, who }, author = entryOf(x.game, m.emisor.id_personaje, who)
  return [
    ...(said ? [{ t: 'Copiar', i: 'copy', run: () => copy(said, 'Copiado.') }, { t: `Apuntar «${said.length > 24 ? `${said.slice(0, 22)}…` : said}»`, i: 'wiki', run: () => { state.entry = { game: x.game, name: said.length <= 60 ? said : '', quote: said, from } } }, { t: 'Buscar esto en la partida', i: 'search', run: () => open({ kind: 'search', game: x.game, q: `"${said.slice(0, 80)}"`, title: 'Buscar' }) }, '-' as const] : []),
    x.write && { t: 'Citar en mi mensaje', i: 'quote', run: x.quote }, { t: 'Copiar el texto', i: 'copy', run: () => copy(new DOMParser().parseFromString(m.texto, 'text/html').body.innerText.trim(), 'Texto copiado.') }, { t: 'Copiar enlace al mensaje', i: 'link', run: () => copy(m.permalink || `${SITE}/partidas/mensaje/${m.id}`) },
    '-',
    look.scene.bookmarks && { t: 'Marcador personal', i: 'star', on: shelf.stars.some(s => s.message === m.id), run: () => attempt(star(place(scene, x.game, x.tab.title, m))) },
    { t: 'Marcar como no leído desde aquí', i: 'mark', run: () => attempt(api.markUnread(scene, m.id).then(() => toast('Marcado como no leído desde este mensaje.'))) },
    { t: 'Apuntar en la enciclopedia', i: 'edit', run: () => { state.entry = { game: x.game, from } } },
    !!author && { t: `${who} en la enciclopedia`, i: 'wiki', run: () => showEntry(x.game, author) },
    '-',
    !!m.emisor.id_personaje && { t: `Ver la ficha de ${who}`, i: 'user', run: () => x.sheet(m.emisor.id_personaje!) }, { t: `Buscar lo que dice ${who}`, i: 'search', run: () => open({ kind: 'search', game: x.game, ref: `author:${who}`, title: `Buscar · ${who}` }) },
    '-',
    x.manage && { t: 'Seleccionar para mover o copiar', i: 'check', run: x.select }, m.permisos.editar && { t: 'Editar', i: 'edit', run: x.edit }, m.permisos.borrar && { t: 'Borrar', i: 'trash', danger: true, run: x.remove },
    '-', { t: 'Abrir en el navegador', i: 'out', run: () => shell('external', m.permalink || `${SITE}/partidas/mensaje/${m.id}`) },
  ]
}
export { current }
