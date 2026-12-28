import type { Req } from '../types'
import { account } from './account'
import { autorol } from './autorol'
import { board } from './board'
import { game } from './game'
import { play } from './play'
import { read } from './read'

/** Cada acción traduce sus argumentos a UNA petición. La interfaz solo puede ejecutar las que figuran aquí. */
export type Action = (...a: any[]) => Req
export interface Area { get: RegExp[]; actions: Record<string, Action> }

export const AREAS: Record<string, Area> = { account, autorol, board, game, play, read }
export const AREA_GET = Object.values(AREAS).flatMap((a) => a.get)
