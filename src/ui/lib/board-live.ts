import { on } from './api'

/**
 * Cambios en directo del tablero. La conexión la lleva el proceso principal; aquí solo se habla con él:
 *   chat('board', { open: id })            entra en el tablero (deja el anterior); responde true si lo admite y,
 *                                          si ya estaba dentro, vuelve a avisar de que la conexión está abierta
 *   chat('board', { close: id })           sale
 *   chat('board', { board: id, event })    envía un evento a los demás
 *   on('board', { board, up })             conexión abierta o perdida
 *   on('board', { board, event })          evento de otra persona (el servidor no devuelve los propios)
 *
 * En la red: espacio «/tableros» de Socket.IO 2, con auth, session_cookie_name y tablero_id en la consulta
 * (la sala la decide tablero_id). Se recibe «emision-io» y se envía «server» con
 * { event: 'emision-io', broadcast: true, ...evento }.
 */
export interface BoardEvent { evento: string; [k: string]: any }
export interface BoardLive { onRemote(cb: (e: BoardEvent) => void): void; onUp(cb: (up: boolean) => void): void; /** Entra en la sala, o vuelve a ella si otra pestaña de tablero la había ocupado. */ join(): void; send(e: BoardEvent): void; readonly up: boolean; close(): void }

let supported = true
const ask = async (arg: unknown) => (await window.desktop.chat('board', JSON.parse(JSON.stringify(arg)))).ok

export function boardLive(id: number): BoardLive {
  let up = false, closed = false, remote: (e: BoardEvent) => void = () => {}, state: (up: boolean) => void = () => {}
  const off = on('board', (m) => {
    if (closed || m?.board !== id) return
    if (typeof m.up === 'boolean') { up = m.up; state(up) }
    if (typeof m.event?.evento === 'string') remote(m.event)
  })
  return {
    get up() { return up },
    onRemote(cb) { remote = cb },
    onUp(cb) { state = cb },
    join() { if (supported && !closed) ask({ open: id }).then((r) => { if (r !== true) supported = false }).catch(() => {}) },
    send(e) { if (supported && up && !closed) ask({ board: id, event: e }).catch(() => {}) },
    close() { if (closed) return; closed = true; off(); if (supported) ask({ close: id }).catch(() => {}) },
  }
}
